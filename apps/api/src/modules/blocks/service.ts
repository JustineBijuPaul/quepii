import { AppError, ErrorCodes, newId } from "@quepii/shared";
import { pool, withTransaction } from "../../infrastructure/db.js";
import { hub } from "../../ws/hub.js";
import { wsEnvelope } from "@quepii/protocol";
import { recordSecurityEvent } from "../security/events.js";

export async function isBlockedEitherWay(userA: string, userB: string): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1 FROM blocks
     WHERE (blocker_user_id = $1 AND blocked_user_id = $2)
        OR (blocker_user_id = $2 AND blocked_user_id = $1)
     LIMIT 1`,
    [userA, userB],
  );
  return Boolean(result.rows[0]);
}

/** Fail closed before messaging / calling / invites / presence share. */
export async function assertNotBlocked(actorUserId: string, otherUserId: string) {
  if (await isBlockedEitherWay(actorUserId, otherUserId)) {
    throw new AppError(ErrorCodes.BLOCKED, "Action not permitted.", 403);
  }
}

export async function listBlocks(userId: string) {
  const result = await pool.query(
    `SELECT id, blocked_user_id, created_at FROM blocks WHERE blocker_user_id = $1
     ORDER BY created_at DESC`,
    [userId],
  );
  return {
    blocks: result.rows.map((r) => ({
      block_id: r.id,
      blocked_user_id: r.blocked_user_id,
      created_at: r.created_at.toISOString(),
    })),
  };
}

/**
 * Block partner (or former partner). Distinct from disconnect:
 * - Records durable block preventing re-invite / communication
 * - Ends active connection if any
 * - Ends active calls
 * - Notifies partner via realtime (no plaintext)
 */
export async function blockUser(auth: { userId: string; deviceId: string }, targetUserId: string) {
  if (targetUserId === auth.userId) {
    throw new AppError(ErrorCodes.VALIDATION_ERROR, "Cannot block yourself.", 400);
  }

  const target = await pool.query(
    `SELECT id FROM users WHERE id = $1 AND deleted_at IS NULL`,
    [targetUserId],
  );
  if (!target.rows[0]) {
    throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "User not found.", 404);
  }

  // Only allow blocking active/former partner (connection membership history) or anyone already connected.
  const related = await pool.query(
    `SELECT 1 FROM connection_members a
     JOIN connection_members b ON a.connection_id = b.connection_id
     WHERE a.user_id = $1 AND b.user_id = $2
     LIMIT 1`,
    [auth.userId, targetUserId],
  );
  const active = await pool.query(
    `SELECT active_connection_id FROM users WHERE id = $1`,
    [auth.userId],
  );
  let isPartner = Boolean(related.rows[0]);
  if (!isPartner && active.rows[0]?.active_connection_id) {
    const conn = await pool.query(
      `SELECT user_a_id, user_b_id FROM connections WHERE id = $1`,
      [active.rows[0].active_connection_id],
    );
    const c = conn.rows[0];
    if (c && (c.user_a_id === targetUserId || c.user_b_id === targetUserId)) {
      isPartner = true;
    }
  }
  if (!isPartner) {
    throw new AppError(ErrorCodes.FORBIDDEN, "Not authorized.", 403);
  }

  const blockId = newId();
  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO blocks (id, blocker_user_id, blocked_user_id)
       VALUES ($1,$2,$3)
       ON CONFLICT (blocker_user_id, blocked_user_id) DO NOTHING`,
      [blockId, auth.userId, targetUserId],
    );

    const me = await client.query(`SELECT active_connection_id FROM users WHERE id = $1 FOR UPDATE`, [
      auth.userId,
    ]);
    const connectionId = me.rows[0]?.active_connection_id as string | undefined;
    if (connectionId) {
      const conn = await client.query(
        `SELECT user_a_id, user_b_id FROM connections WHERE id = $1 FOR UPDATE`,
        [connectionId],
      );
      const row = conn.rows[0];
      if (
        row &&
        (row.user_a_id === targetUserId || row.user_b_id === targetUserId) &&
        (row.user_a_id === auth.userId || row.user_b_id === auth.userId)
      ) {
        await client.query(
          `UPDATE connections SET status = 'disconnected', disconnected_at = now(), updated_at = now()
           WHERE id = $1`,
          [connectionId],
        );
        await client.query(
          `UPDATE users SET active_connection_id = NULL, updated_at = now()
           WHERE id IN ($1, $2)`,
          [row.user_a_id, row.user_b_id],
        );
        await client.query(
          `UPDATE connection_members SET is_active = false WHERE connection_id = $1`,
          [connectionId],
        );
        await client.query(
          `UPDATE calls SET status = CASE WHEN status IN ('ringing','active') THEN 'ended' ELSE status END,
             ended_at = COALESCE(ended_at, now()), end_reason = COALESCE(end_reason, 'blocked')
           WHERE connection_id = $1 AND status IN ('ringing','active')`,
          [connectionId],
        );
      }
    }
  });

  hub.publishToUser(
    targetUserId,
    wsEnvelope("connection.changed", { reason: "blocked" }),
  );
  hub.publishToUser(auth.userId, wsEnvelope("connection.changed", { reason: "blocked" }));

  await recordSecurityEvent(auth.userId, auth.deviceId, "user.blocked", {
    target_user_id: targetUserId,
  });

  return { blocked: true, blocked_user_id: targetUserId };
}

export async function unblockUser(auth: { userId: string; deviceId: string }, targetUserId: string) {
  const result = await pool.query(
    `DELETE FROM blocks WHERE blocker_user_id = $1 AND blocked_user_id = $2 RETURNING id`,
    [auth.userId, targetUserId],
  );
  if (!result.rows[0]) {
    throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Block not found.", 404);
  }
  await recordSecurityEvent(auth.userId, auth.deviceId, "user.unblocked", {
    target_user_id: targetUserId,
  });
  // Unblock does NOT auto-reconnect — user must create a new invite.
  return { unblocked: true, blocked_user_id: targetUserId };
}
