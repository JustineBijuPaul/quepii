import { createHash } from "node:crypto";
import { AppError, ErrorCodes } from "@quepii/shared";
import type { SendMessageInput } from "@quepii/validation";
import { pool, withTransaction } from "../../infrastructure/db.js";
import { decodeKeyMaterial } from "../../shared/crypto-util.js";
import { encodeSyncCursor, parseAnyCursor } from "./sync-cursor.js";
import { clampReceiptStatus } from "./receipt-policy.js";
import { assertNotBlocked } from "../blocks/service.js";

/**
 * Backend stores and routes ciphertext envelopes only.
 * Never accept or return plaintext private content.
 * Object-level authorization: sender must own device; conversation must belong to active connection.
 */
export async function sendEncryptedMessage(
  auth: { userId: string; deviceId: string },
  input: SendMessageInput,
  idempotencyKey?: string,
) {
  return withTransaction(async (client) => {
    if (idempotencyKey) {
      const existing = await client.query(
        `SELECT message_id FROM message_idempotency
         WHERE user_id = $1 AND idempotency_key = $2`,
        [auth.userId, idempotencyKey],
      );
      if (existing.rows[0]) {
        return { message_id: existing.rows[0].message_id as string, duplicate: true };
      }
    }

    const senderDevice = await client.query(
      `SELECT id, status FROM devices WHERE id = $1 AND user_id = $2`,
      [auth.deviceId, auth.userId],
    );
    if (!senderDevice.rows[0] || senderDevice.rows[0].status !== "active") {
      throw new AppError(ErrorCodes.DEVICE_REVOKED, "Sender device is not active.", 403);
    }
    // Clients MUST NOT impersonate another device by submitting its ID.
    if (auth.deviceId !== senderDevice.rows[0].id) {
      throw new AppError(ErrorCodes.FORBIDDEN, "Device mismatch.", 403);
    }

    const conv = await client.query(
      `SELECT c.id AS conversation_id, conn.id AS connection_id, conn.user_a_id, conn.user_b_id, conn.status
       FROM conversations c
       JOIN connections conn ON conn.id = c.connection_id
       WHERE c.id = $1`,
      [input.conversation_id],
    );
    const conversation = conv.rows[0];
    if (!conversation || conversation.status !== "connected") {
      throw new AppError(ErrorCodes.FORBIDDEN, "Not authorized for this conversation.", 403);
    }
    if (
      conversation.user_a_id !== auth.userId &&
      conversation.user_b_id !== auth.userId
    ) {
      throw new AppError(ErrorCodes.FORBIDDEN, "Not authorized for this conversation.", 403);
    }

    const recipientDevice = await client.query(
      `SELECT d.id, d.user_id, d.status
       FROM devices d
       WHERE d.id = $1`,
      [input.recipient_device_id],
    );
    const recipient = recipientDevice.rows[0];
    if (!recipient || recipient.status !== "active") {
      throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Recipient device not found.", 404);
    }
    const partnerId =
      conversation.user_a_id === auth.userId
        ? conversation.user_b_id
        : conversation.user_a_id;
    if (recipient.user_id !== partnerId && recipient.user_id !== auth.userId) {
      // Allow multi-device sync to own devices + partner devices only
      throw new AppError(ErrorCodes.FORBIDDEN, "Recipient device not authorized.", 403);
    }
    if (recipient.user_id === partnerId) {
      await assertNotBlocked(auth.userId, partnerId);
    }

    const ciphertext = decodeKeyMaterial(input.ciphertext);
    const protocolHeader = input.protocol_header
      ? decodeKeyMaterial(input.protocol_header)
      : null;
    const ciphertextHash = createHash("sha256").update(ciphertext).digest();

    await client.query(
      `INSERT INTO messages (
        id, conversation_id, sender_device_id, recipient_device_id, message_type,
        protocol_version, ciphertext, protocol_header, ciphertext_hash,
        client_created_at, expires_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        input.message_id,
        input.conversation_id,
        auth.deviceId,
        input.recipient_device_id,
        input.message_type,
        input.protocol_version,
        ciphertext,
        protocolHeader,
        ciphertextHash,
        input.client_created_at ? new Date(input.client_created_at) : null,
        input.expires_at ? new Date(input.expires_at) : null,
      ],
    );

    await client.query(
      `INSERT INTO message_delivery (message_id, device_id, status)
       VALUES ($1,$2,'pending')
       ON CONFLICT DO NOTHING`,
      [input.message_id, input.recipient_device_id],
    );

    if (idempotencyKey) {
      await client.query(
        `INSERT INTO message_idempotency (idempotency_key, user_id, message_id)
         VALUES ($1,$2,$3)`,
        [idempotencyKey, auth.userId, input.message_id],
      );
    }

    await client.query(
      `UPDATE conversations SET updated_at = now() WHERE id = $1`,
      [input.conversation_id],
    );

    return {
      message_id: input.message_id,
      duplicate: false,
      recipient_user_id: recipient.user_id as string,
      conversation_id: input.conversation_id,
    };
  });
}

function mapMessageRow(m: Record<string, unknown>, includeCiphertext: boolean) {
  const deleted = Boolean(m.deleted_at);
  const expired = m.expires_at ? new Date(m.expires_at as string | Date) < new Date() : false;
  const unavailable = deleted || expired;
  return {
    type: unavailable ? ("message.tombstone" as const) : ("message" as const),
    version: m.protocol_version as number,
    conversation_id: m.conversation_id as string,
    sender_device_id: m.sender_device_id as string,
    recipient_device_id: (m.recipient_device_id as string | null) ?? null,
    message_id: m.id as string,
    message_type: m.message_type as string,
    ciphertext:
      includeCiphertext && !unavailable
        ? Buffer.from(m.ciphertext as Buffer).toString("base64url")
        : undefined,
    protocol_header:
      includeCiphertext && !unavailable && m.protocol_header
        ? Buffer.from(m.protocol_header as Buffer).toString("base64url")
        : undefined,
    created_at: (m.server_received_at as Date).toISOString(),
    expires_at: m.expires_at ? (m.expires_at as Date).toISOString() : null,
    deleted: deleted || expired,
  };
}

export async function syncMessages(
  auth: { userId: string; deviceId: string },
  conversationId: string,
  cursor?: string,
  limit = 50,
) {
  const conv = await pool.query(
    `SELECT c.id, conn.user_a_id, conn.user_b_id, conn.status
     FROM conversations c
     JOIN connections conn ON conn.id = c.connection_id
     WHERE c.id = $1`,
    [conversationId],
  );
  const conversation = conv.rows[0];
  if (
    !conversation ||
    conversation.status !== "connected" ||
    (conversation.user_a_id !== auth.userId && conversation.user_b_id !== auth.userId)
  ) {
    throw new AppError(ErrorCodes.SYNC_NOT_AUTHORIZED, "Not authorized for this conversation.", 403);
  }

  const parsed = parseAnyCursor(cursor, conversationId);
  const params: unknown[] = [conversationId, auth.deviceId, Math.min(limit, 100)];
  let cursorClause = "";
  if (parsed) {
    cursorClause = `AND (m.server_received_at, m.id) < ($4::timestamptz, $5::uuid)`;
    params.push(parsed.t, parsed.i);
  }

  const result = await pool.query(
    `SELECT m.*
     FROM messages m
     WHERE m.conversation_id = $1
       AND (m.recipient_device_id = $2 OR m.sender_device_id = $2
            OR m.recipient_device_id IS NULL)
       ${cursorClause}
     ORDER BY m.server_received_at DESC, m.id DESC
     LIMIT $3`,
    params,
  );

  const messages = result.rows.map((m) => mapMessageRow(m, true));
  // Backward-compatible shape + opaque next_cursor
  const legacy = messages
    .filter((m) => !m.deleted && m.ciphertext)
    .map(({ type: _t, deleted: _d, expires_at: _e, ...rest }) => rest);

  const last = result.rows[result.rows.length - 1];
  const nextCursor = last
    ? encodeSyncCursor({
        v: 1,
        t: last.server_received_at.toISOString(),
        i: last.id,
        c: conversationId,
      })
    : null;

  await pool.query(
    `INSERT INTO device_sync_cursors (device_id, cursor_token, updated_at)
     VALUES ($1, COALESCE($2, ''), now())
     ON CONFLICT (device_id) DO UPDATE SET cursor_token = EXCLUDED.cursor_token, updated_at = now()`,
    [auth.deviceId, nextCursor ?? cursor ?? ""],
  );

  return { messages: legacy, items: messages, next_cursor: nextCursor };
}

/**
 * Global incremental sync across the user's active conversation.
 * Cursor is opaque; cross-conversation cursor IDs cannot escalate access.
 */
export async function syncAll(
  auth: { userId: string; deviceId: string },
  cursor?: string,
  limit = 50,
) {
  const connection = await pool.query(
    `SELECT c.id AS conversation_id, conn.user_a_id, conn.user_b_id, conn.status
     FROM users u
     JOIN connections conn ON conn.id = u.active_connection_id AND conn.status = 'connected'
     JOIN conversations c ON c.connection_id = conn.id
     WHERE u.id = $1`,
    [auth.userId],
  );
  if (!connection.rows[0]) {
    return { items: [], next_cursor: null };
  }
  const conversationId = connection.rows[0].conversation_id as string;
  const result = await syncMessages(auth, conversationId, cursor, limit);
  return {
    items: result.items.map((item) =>
      item.type === "message.tombstone"
        ? { type: item.type, message_id: item.message_id, conversation_id: item.conversation_id }
        : { type: "message", message: item },
    ),
    next_cursor: result.next_cursor,
  };
}

export async function updateDelivery(
  auth: { userId: string; deviceId: string },
  messageId: string,
  status: "delivered" | "read",
) {
  const msg = await pool.query(
    `SELECT m.id, m.recipient_device_id, m.sender_device_id, m.conversation_id,
            c.user_a_id, c.user_b_id
     FROM messages m
     JOIN conversations conv ON conv.id = m.conversation_id
     JOIN connections c ON c.id = conv.connection_id
     WHERE m.id = $1`,
    [messageId],
  );
  const row = msg.rows[0];
  if (!row) {
    throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Message not found.", 404);
  }
  if (row.user_a_id !== auth.userId && row.user_b_id !== auth.userId) {
    throw new AppError(ErrorCodes.FORBIDDEN, "Not authorized.", 403);
  }
  if (row.recipient_device_id && row.recipient_device_id !== auth.deviceId) {
    // Only the target device marks delivered/read for its copy
    throw new AppError(ErrorCodes.FORBIDDEN, "Not authorized for this delivery record.", 403);
  }

  const privacy = await pool.query(
    `SELECT read_receipts FROM privacy_settings WHERE user_id = $1`,
    [auth.userId],
  );
  const readReceiptsEnabled = privacy.rows[0]?.read_receipts !== false;
  const effective = clampReceiptStatus(status, readReceiptsEnabled);

  const fields =
    effective === "delivered"
      ? `status = 'delivered', delivered_at = COALESCE(delivered_at, now())`
      : `status = 'read', delivered_at = COALESCE(delivered_at, now()), read_at = COALESCE(read_at, now())`;

  const updated = await pool.query(
    `UPDATE message_delivery SET ${fields}
     WHERE message_id = $1 AND device_id = $2`,
    [messageId, auth.deviceId],
  );

  return {
    updated: (updated.rowCount ?? 0) > 0,
    status: effective,
    conversation_id: row.conversation_id as string,
    sender_device_id: row.sender_device_id as string,
    partner_user_id:
      (row.user_a_id === auth.userId ? row.user_b_id : row.user_a_id) as string,
  };
}
