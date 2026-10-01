import { AppError, ErrorCodes, newId } from "@quepii/shared";
import type { CreateSnapInput } from "@quepii/validation";
import { env } from "../../config/env.js";
import { pool, withTransaction } from "../../infrastructure/db.js";
import { recordSecurityEvent } from "../security/events.js";

async function assertConversationMember(userId: string, conversationId: string) {
  const conv = await pool.query(
    `SELECT c.id, conn.user_a_id, conn.user_b_id, conn.status, conn.id AS connection_id
     FROM conversations c
     JOIN connections conn ON conn.id = c.connection_id
     WHERE c.id = $1`,
    [conversationId],
  );
  const row = conv.rows[0];
  if (
    !row ||
    row.status !== "connected" ||
    (row.user_a_id !== userId && row.user_b_id !== userId)
  ) {
    throw new AppError(ErrorCodes.SNAP_NOT_AUTHORIZED, "Not authorized for this conversation.", 403);
  }
  return row;
}

export async function createSnap(
  auth: { userId: string; deviceId: string },
  input: CreateSnapInput,
) {
  await assertConversationMember(auth.userId, input.conversation_id);

  const message = await pool.query(
    `SELECT id, conversation_id, sender_device_id, message_type, expires_at
     FROM messages WHERE id = $1 AND deleted_at IS NULL`,
    [input.message_id],
  );
  const msg = message.rows[0];
  if (!msg || msg.conversation_id !== input.conversation_id) {
    throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Snap message not found.", 404);
  }
  if (msg.sender_device_id !== auth.deviceId) {
    throw new AppError(ErrorCodes.SNAP_NOT_AUTHORIZED, "Only the sender can register a snap.", 403);
  }
  if (msg.message_type !== "snap") {
    throw new AppError(ErrorCodes.VALIDATION_ERROR, "Message type must be snap.", 400);
  }

  const media = await pool.query(
    `SELECT id, owner_user_id, upload_status, connection_id, deleted_at
     FROM media_objects WHERE id = $1`,
    [input.media_id],
  );
  const mediaRow = media.rows[0];
  if (!mediaRow || mediaRow.deleted_at || mediaRow.upload_status !== "complete") {
    throw new AppError(ErrorCodes.ATTACHMENT_NOT_FOUND, "Snap media not ready.", 404);
  }
  if (mediaRow.owner_user_id !== auth.userId) {
    throw new AppError(ErrorCodes.ATTACHMENT_NOT_AUTHORIZED, "Media not owned by sender.", 403);
  }

  const expiresAt = input.expires_at
    ? new Date(input.expires_at)
    : new Date(Date.now() + env.SNAP_DEFAULT_TTL_SECONDS * 1000);
  if (expiresAt.getTime() <= Date.now()) {
    throw new AppError(ErrorCodes.VALIDATION_ERROR, "expires_at must be in the future.", 400);
  }

  const snapId = newId();
  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO snaps (id, message_id, media_id, expires_at, view_once)
       VALUES ($1,$2,$3,$4,$5)`,
      [snapId, input.message_id, input.media_id, expiresAt, input.view_once ?? true],
    );
    await client.query(
      `UPDATE media_objects SET kind = 'snap', expires_at = $2 WHERE id = $1`,
      [input.media_id, expiresAt],
    );
    await client.query(
      `INSERT INTO message_media (message_id, media_id) VALUES ($1,$2)
       ON CONFLICT DO NOTHING`,
      [input.message_id, input.media_id],
    );
  });

  await recordSecurityEvent(auth.userId, auth.deviceId, "snap.created", { snap_id: snapId });
  return {
    snap_id: snapId,
    message_id: input.message_id,
    media_id: input.media_id,
    expires_at: expiresAt.toISOString(),
    view_once: input.view_once ?? true,
  };
}

export async function listSnaps(auth: { userId: string; deviceId: string }) {
  const result = await pool.query(
    `SELECT s.id, s.message_id, s.media_id, s.opened_at, s.expires_at, s.view_once,
            s.opened_by_device_id, s.created_at, m.conversation_id
     FROM snaps s
     JOIN messages m ON m.id = s.message_id
     JOIN conversations c ON c.id = m.conversation_id
     JOIN connections conn ON conn.id = c.connection_id
     WHERE s.deleted_at IS NULL
       AND (conn.user_a_id = $1 OR conn.user_b_id = $1)
       AND conn.status = 'connected'
     ORDER BY s.created_at DESC
     LIMIT 100`,
    [auth.userId],
  );

  return {
    snaps: result.rows.map((s) => ({
      snap_id: s.id,
      message_id: s.message_id,
      media_id: s.media_id,
      conversation_id: s.conversation_id,
      opened: Boolean(s.opened_at),
      opened_at: s.opened_at?.toISOString?.() ?? null,
      expires_at: s.expires_at.toISOString(),
      expired: s.expires_at < new Date(),
      view_once: s.view_once,
      created_at: s.created_at.toISOString(),
    })),
  };
}

/**
 * Atomic one-time open. Concurrent opens: exactly one winner via FOR UPDATE.
 */
export async function openSnap(
  auth: { userId: string; deviceId: string },
  snapId: string,
) {
  return withTransaction(async (client) => {
    const result = await client.query(
      `SELECT s.*, m.conversation_id, m.recipient_device_id, m.sender_device_id,
              conn.user_a_id, conn.user_b_id, conn.status
       FROM snaps s
       JOIN messages m ON m.id = s.message_id
       JOIN conversations c ON c.id = m.conversation_id
       JOIN connections conn ON conn.id = c.connection_id
       WHERE s.id = $1
       FOR UPDATE OF s`,
      [snapId],
    );
    const snap = result.rows[0];
    if (!snap || snap.deleted_at) {
      throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Snap not found.", 404);
    }
    if (snap.status !== "connected") {
      throw new AppError(ErrorCodes.SNAP_NOT_AUTHORIZED, "Not authorized.", 403);
    }
    if (snap.user_a_id !== auth.userId && snap.user_b_id !== auth.userId) {
      throw new AppError(ErrorCodes.SNAP_NOT_AUTHORIZED, "Not authorized.", 403);
    }
    // Recipient device (or any partner device) may open; sender may not "open" own view-once.
    if (snap.sender_device_id === auth.deviceId && snap.view_once) {
      throw new AppError(ErrorCodes.SNAP_NOT_AUTHORIZED, "Sender cannot open view-once snap.", 403);
    }
    if (snap.expires_at < new Date()) {
      await client.query(`UPDATE snaps SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL`, [
        snapId,
      ]);
      throw new AppError(ErrorCodes.SNAP_EXPIRED, "Snap has expired.", 410);
    }
    if (snap.opened_at && snap.view_once) {
      throw new AppError(ErrorCodes.SNAP_ALREADY_OPENED, "Snap was already opened.", 409);
    }

    const opened = await client.query(
      `UPDATE snaps
       SET opened_at = COALESCE(opened_at, now()), opened_by_device_id = COALESCE(opened_by_device_id, $2)
       WHERE id = $1 AND (opened_at IS NULL OR view_once = false)
       RETURNING opened_at, opened_by_device_id`,
      [snapId, auth.deviceId],
    );
    if (!opened.rowCount) {
      throw new AppError(ErrorCodes.SNAP_ALREADY_OPENED, "Snap was already opened.", 409);
    }

    // View-once: short grace window for ciphertext download after open, then expire.
    // Does not guarantee destruction of already-copied pixels on the recipient device.
    if (snap.view_once) {
      await client.query(
        `UPDATE media_objects SET expires_at = now() + interval '2 minutes' WHERE id = $1`,
        [snap.media_id],
      );
    }

    return {
      snap_id: snapId,
      media_id: snap.media_id,
      message_id: snap.message_id,
      opened_at: opened.rows[0].opened_at.toISOString(),
      // Ciphertext still fetched via media download while authorized; no plaintext here.
    };
  }).then(async (result) => {
    await recordSecurityEvent(auth.userId, auth.deviceId, "snap.opened", { snap_id: snapId });
    return result;
  });
}

export async function deleteSnap(auth: { userId: string; deviceId: string }, snapId: string) {
  const result = await pool.query(
    `SELECT s.id, m.sender_device_id, conn.user_a_id, conn.user_b_id
     FROM snaps s
     JOIN messages m ON m.id = s.message_id
     JOIN conversations c ON c.id = m.conversation_id
     JOIN connections conn ON conn.id = c.connection_id
     WHERE s.id = $1`,
    [snapId],
  );
  const snap = result.rows[0];
  if (!snap) {
    throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Snap not found.", 404);
  }
  if (snap.user_a_id !== auth.userId && snap.user_b_id !== auth.userId) {
    throw new AppError(ErrorCodes.SNAP_NOT_AUTHORIZED, "Not authorized.", 403);
  }
  await pool.query(`UPDATE snaps SET deleted_at = now() WHERE id = $1`, [snapId]);
  await recordSecurityEvent(auth.userId, auth.deviceId, "snap.deleted", { snap_id: snapId });
  return { deleted: true };
}
