import { randomBytes } from "node:crypto";
import { AppError, ErrorCodes, canonicalUserPair, newId } from "@quepii/shared";
import { env } from "../../config/env.js";
import { pool, withTransaction } from "../../infrastructure/db.js";
import { hashToken } from "../../shared/crypto-util.js";
import { recordSecurityEvent } from "../security/events.js";
import { assertNotBlocked, isBlockedEitherWay } from "../blocks/service.js";

async function getPublicUser(userId: string) {
  const result = await pool.query(
    `SELECT id, username, display_name, profile_media_id, created_at
     FROM users WHERE id = $1 AND deleted_at IS NULL`,
    [userId],
  );
  const u = result.rows[0];
  if (!u) return null;
  return {
    id: u.id,
    username: u.username,
    display_name: u.display_name,
    profile_photo: u.profile_media_id ? { media_id: u.profile_media_id } : null,
    created_at: u.created_at.toISOString(),
  };
}

export async function getActiveConnection(userId: string) {
  const result = await pool.query(
    `SELECT c.*, conv.id AS conversation_id
     FROM users u
     JOIN connections c ON c.id = u.active_connection_id AND c.status = 'connected'
     JOIN conversations conv ON conv.connection_id = c.id
     WHERE u.id = $1`,
    [userId],
  );
  const row = result.rows[0];
  if (!row) return { connection: null };

  const partnerId = row.user_a_id === userId ? row.user_b_id : row.user_a_id;
  const partner = await getPublicUser(partnerId);
  if (!partner) return { connection: null };

  return {
    id: row.id,
    status: row.status,
    partner,
    conversation_id: row.conversation_id,
    created_at: row.created_at.toISOString(),
  };
}

/** Revoke all active invites for the creator (explicit cancel). */
export async function cancelActiveInvitations(userId: string) {
  const result = await pool.query(
    `UPDATE connection_invitations SET status = 'revoked'
     WHERE creator_user_id = $1 AND status = 'active'
     RETURNING id`,
    [userId],
  );
  await recordSecurityEvent(userId, null, "connection.invite_cancelled", {
    count: result.rowCount ?? 0,
  });
  return { cancelled: true, count: result.rowCount ?? 0 };
}

export async function createInvitation(userId: string) {
  const user = await pool.query(
    `SELECT active_connection_id FROM users WHERE id = $1 AND status = 'active'`,
    [userId],
  );
  if (!user.rows[0]) {
    throw new AppError(ErrorCodes.FORBIDDEN, "Account is not active.", 403);
  }
  if (user.rows[0].active_connection_id) {
    throw new AppError(
      ErrorCodes.ALREADY_CONNECTED,
      "An active partner connection already exists.",
      409,
    );
  }

  // Revoke previous active invites for this user
  await pool.query(
    `UPDATE connection_invitations SET status = 'revoked'
     WHERE creator_user_id = $1 AND status = 'active'`,
    [userId],
  );

  const invitationId = newId();
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + env.INVITE_TTL_SECONDS * 1000);

  await pool.query(
    `INSERT INTO connection_invitations (id, creator_user_id, token_hash, status, expires_at)
     VALUES ($1,$2,$3,'active',$4)`,
    [invitationId, userId, tokenHash, expiresAt],
  );

  return {
    invitation_id: invitationId,
    token,
    expires_at: expiresAt.toISOString(),
  };
}

/**
 * Partner acceptance is transactional.
 * INV: user can have 0 or 1 active partners — never 2+.
 * Enforced via SELECT FOR UPDATE + connection_members unique partial index.
 */
export async function redeemInvitation(redeemerUserId: string, token: string) {
  const tokenHash = hashToken(token);

  return withTransaction(async (client) => {
    const inviteResult = await client.query(
      `SELECT * FROM connection_invitations WHERE token_hash = $1 FOR UPDATE`,
      [tokenHash],
    );
    const invite = inviteResult.rows[0];
    if (!invite || invite.status !== "active" || invite.expires_at < new Date()) {
      throw new AppError(ErrorCodes.INVITE_INVALID, "Invitation is invalid or expired.", 400);
    }
    if (invite.creator_user_id === redeemerUserId) {
      throw new AppError(ErrorCodes.VALIDATION_ERROR, "Cannot redeem your own invitation.", 400);
    }
    if (await isBlockedEitherWay(redeemerUserId, invite.creator_user_id)) {
      throw new AppError(ErrorCodes.BLOCKED, "Action not permitted.", 403);
    }

    // Lock both users in deterministic order to avoid deadlocks
    const [first, second] = canonicalUserPair(invite.creator_user_id, redeemerUserId);
    const users = await client.query(
      `SELECT id, active_connection_id, status FROM users
       WHERE id IN ($1, $2) FOR UPDATE`,
      [first, second],
    );
    if (users.rowCount !== 2) {
      throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "User not found.", 404);
    }
    for (const u of users.rows) {
      if (u.status !== "active") {
        throw new AppError(ErrorCodes.FORBIDDEN, "Account is not active.", 403);
      }
      if (u.active_connection_id) {
        throw new AppError(
          ErrorCodes.ALREADY_CONNECTED,
          "One or both users already have an active partner connection.",
          409,
        );
      }
    }

    const connectionId = newId();
    const conversationId = newId();
    const [userA, userB] = canonicalUserPair(invite.creator_user_id, redeemerUserId);

    await client.query(
      `INSERT INTO connections (id, user_a_id, user_b_id, status)
       VALUES ($1,$2,$3,'connected')`,
      [connectionId, userA, userB],
    );
    await client.query(
      `INSERT INTO connection_members (connection_id, user_id, is_active)
       VALUES ($1,$2,true), ($1,$3,true)`,
      [connectionId, userA, userB],
    );
    await client.query(
      `UPDATE users SET active_connection_id = $2, updated_at = now()
       WHERE id IN ($1, $3)`,
      [userA, connectionId, userB],
    );
    await client.query(
      `INSERT INTO conversations (id, connection_id) VALUES ($1,$2)`,
      [conversationId, connectionId],
    );
    await client.query(
      `UPDATE connection_invitations
       SET status = 'redeemed', redeemed_at = now(), redeemed_by_user_id = $2
       WHERE id = $1`,
      [invite.id, redeemerUserId],
    );

    return {
      connectionId,
      conversationId,
      partnerId: invite.creator_user_id,
      createdAt: new Date(),
    };
  }).then(async (created) => {
    await recordSecurityEvent(redeemerUserId, null, "connection.created", {
      connection_id: created.connectionId,
    });
    await recordSecurityEvent(created.partnerId, null, "connection.created", {
      connection_id: created.connectionId,
    });
    const partner = await getPublicUser(created.partnerId);
    return {
      id: created.connectionId,
      status: "connected" as const,
      partner: partner!,
      conversation_id: created.conversationId,
      created_at: created.createdAt.toISOString(),
    };
  });
}

/**
 * List active partner devices for prekey/session establishment.
 * Never returns private keys or session tokens.
 */
export async function listPartnerDevices(userId: string) {
  const connection = await getActiveConnection(userId);
  if (!("id" in connection) || !connection.id || !connection.partner) {
    throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "No active connection.", 404);
  }
  const partnerId = connection.partner.id;
  const result = await pool.query(
    `SELECT id, platform, device_name, verification_status, status, last_seen_at, created_at,
            identity_key_algorithm, identity_public_key
     FROM devices
     WHERE user_id = $1 AND status = 'active'
     ORDER BY last_seen_at DESC NULLS LAST, created_at DESC`,
    [partnerId],
  );
  return {
    connection_id: connection.id,
    conversation_id: connection.conversation_id,
    devices: result.rows.map((d) => ({
      id: d.id,
      platform: d.platform,
      device_name: d.device_name,
      verification_status: d.verification_status,
      status: d.status,
      last_seen_at: d.last_seen_at?.toISOString?.() ?? null,
      created_at: d.created_at.toISOString(),
      identity_algorithm: d.identity_key_algorithm,
      identity_key: Buffer.from(d.identity_public_key).toString("base64url"),
    })),
  };
}

export async function disconnectConnection(userId: string) {
  return withTransaction(async (client) => {
    const user = await client.query(
      `SELECT active_connection_id FROM users WHERE id = $1 FOR UPDATE`,
      [userId],
    );
    const connectionId = user.rows[0]?.active_connection_id as string | null;
    if (!connectionId) {
      throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "No active connection.", 404);
    }

    const conn = await client.query(
      `SELECT * FROM connections WHERE id = $1 FOR UPDATE`,
      [connectionId],
    );
    if (!conn.rows[0] || conn.rows[0].status !== "connected") {
      throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "No active connection.", 404);
    }

    await client.query(
      `UPDATE connections SET status = 'disconnected', disconnected_at = now(), updated_at = now()
       WHERE id = $1`,
      [connectionId],
    );
    await client.query(
      `UPDATE connection_members SET is_active = false WHERE connection_id = $1`,
      [connectionId],
    );
    await client.query(
      `UPDATE users SET active_connection_id = NULL, updated_at = now()
       WHERE active_connection_id = $1`,
      [connectionId],
    );

    return { disconnected: true, connection_id: connectionId };
  }).then(async (result) => {
    await recordSecurityEvent(userId, null, "connection.disconnected", {
      connection_id: result.connection_id,
    });
    return { disconnected: true };
  });
}
