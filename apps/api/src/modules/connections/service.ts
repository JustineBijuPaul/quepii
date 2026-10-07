import { randomBytes } from "node:crypto";
import { AppError, ErrorCodes, canonicalUserPair, newId } from "@quepii/shared";
import { env } from "../../config/env.js";
import { pool, withTransaction } from "../../infrastructure/db.js";
import { hashToken } from "../../shared/crypto-util.js";
import { recordSecurityEvent } from "../security/events.js";
import { isBlockedEitherWay } from "../blocks/service.js";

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

function inviteUrl(token: string) {
  const base = env.APP_URL.replace(/\/$/, "");
  return `${base}/connect?token=${encodeURIComponent(token)}`;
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
  if (row) {
    const partnerId = row.user_a_id === userId ? row.user_b_id : row.user_a_id;
    const partner = await getPublicUser(partnerId);
    if (partner) {
      return {
        id: row.id,
        status: row.status,
        partner,
        conversation_id: row.conversation_id,
        created_at: row.created_at.toISOString(),
      };
    }
  }

  // No active partner — surface invite / pending-request state for onboarding UI.
  const outbound = await pool.query(
    `SELECT id, status, expires_at, redeemed_by_user_id, created_at
     FROM connection_invitations
     WHERE creator_user_id = $1 AND status IN ('active', 'pending_acceptance')
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId],
  );
  const outboundRow = outbound.rows[0] ?? null;
  let requester = null;
  if (outboundRow?.status === "pending_acceptance" && outboundRow.redeemed_by_user_id) {
    requester = await getPublicUser(outboundRow.redeemed_by_user_id);
  }

  const inbound = await pool.query(
    `SELECT id, status, expires_at, creator_user_id, created_at
     FROM connection_invitations
     WHERE redeemed_by_user_id = $1 AND status = 'pending_acceptance'
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId],
  );
  const inboundRow = inbound.rows[0] ?? null;
  const creator = inboundRow ? await getPublicUser(inboundRow.creator_user_id) : null;

  return {
    connection: null,
    outbound_invite: outboundRow
      ? {
          invitation_id: outboundRow.id,
          status: outboundRow.status as "active" | "pending_acceptance",
          expires_at: outboundRow.expires_at.toISOString(),
          requester,
        }
      : null,
    my_request: inboundRow
      ? {
          invitation_id: inboundRow.id,
          status: "pending_acceptance" as const,
          expires_at: inboundRow.expires_at.toISOString(),
          creator,
        }
      : null,
  };
}

/** Revoke all active/pending invites for the creator (explicit cancel). */
export async function cancelActiveInvitations(userId: string) {
  const result = await pool.query(
    `UPDATE connection_invitations SET status = 'revoked'
     WHERE creator_user_id = $1 AND status IN ('active', 'pending_acceptance')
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

  // Keep a pending request — creator must decide before creating a new invite.
  const pending = await pool.query(
    `SELECT id FROM connection_invitations
     WHERE creator_user_id = $1 AND status = 'pending_acceptance'
     LIMIT 1`,
    [userId],
  );
  if (pending.rowCount) {
    throw new AppError(
      ErrorCodes.CONFLICT,
      "You have a pending connection request. Approve or reject it first.",
      409,
    );
  }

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
    invite_url: inviteUrl(token),
    expires_at: expiresAt.toISOString(),
  };
}

/**
 * Partner requests to join via invite token.
 * Does NOT create the connection — creator must approve.
 */
export async function redeemInvitation(redeemerUserId: string, token: string) {
  const tokenHash = hashToken(token);

  const pending = await withTransaction(async (client) => {
    const inviteResult = await client.query(
      `SELECT * FROM connection_invitations WHERE token_hash = $1 FOR UPDATE`,
      [tokenHash],
    );
    const invite = inviteResult.rows[0];
    if (!invite || invite.expires_at < new Date()) {
      throw new AppError(ErrorCodes.INVITE_INVALID, "Invitation is invalid or expired.", 400);
    }
    if (invite.status === "pending_acceptance" && invite.redeemed_by_user_id === redeemerUserId) {
      return {
        invitationId: invite.id as string,
        creatorId: invite.creator_user_id as string,
        expiresAt: invite.expires_at as Date,
        alreadyPending: true,
      };
    }
    if (invite.status !== "active") {
      throw new AppError(ErrorCodes.INVITE_INVALID, "Invitation is invalid or expired.", 400);
    }
    if (invite.creator_user_id === redeemerUserId) {
      throw new AppError(ErrorCodes.VALIDATION_ERROR, "Cannot redeem your own invitation.", 400);
    }
    if (await isBlockedEitherWay(redeemerUserId, invite.creator_user_id)) {
      throw new AppError(ErrorCodes.BLOCKED, "Action not permitted.", 403);
    }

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

    await client.query(
      `UPDATE connection_invitations
       SET status = 'pending_acceptance', redeemed_by_user_id = $2, redeemed_at = now()
       WHERE id = $1`,
      [invite.id, redeemerUserId],
    );

    return {
      invitationId: invite.id as string,
      creatorId: invite.creator_user_id as string,
      expiresAt: invite.expires_at as Date,
      alreadyPending: false,
    };
  });

  await recordSecurityEvent(redeemerUserId, null, "connection.request_submitted", {
    invitation_id: pending.invitationId,
  });
  await recordSecurityEvent(pending.creatorId, null, "connection.request_received", {
    invitation_id: pending.invitationId,
  });

  const creator = await getPublicUser(pending.creatorId);
  return {
    status: "pending_acceptance" as const,
    invitation_id: pending.invitationId,
    expires_at: pending.expiresAt.toISOString(),
    creator: creator!,
    message: pending.alreadyPending
      ? "Connection request already sent. Waiting for your partner to approve."
      : "Connection request sent. Waiting for your partner to approve.",
  };
}

/**
 * Creator approves a pending request → creates the one-partner connection.
 */
export async function approveInvitation(creatorUserId: string, invitationId: string) {
  const created = await withTransaction(async (client) => {
    const inviteResult = await client.query(
      `SELECT * FROM connection_invitations WHERE id = $1 FOR UPDATE`,
      [invitationId],
    );
    const invite = inviteResult.rows[0];
    if (
      !invite ||
      invite.creator_user_id !== creatorUserId ||
      invite.status !== "pending_acceptance" ||
      !invite.redeemed_by_user_id ||
      invite.expires_at < new Date()
    ) {
      throw new AppError(
        ErrorCodes.INVITE_INVALID,
        "No pending connection request to approve.",
        400,
      );
    }

    const redeemerUserId = invite.redeemed_by_user_id as string;
    if (await isBlockedEitherWay(creatorUserId, redeemerUserId)) {
      throw new AppError(ErrorCodes.BLOCKED, "Action not permitted.", 403);
    }

    const [first, second] = canonicalUserPair(creatorUserId, redeemerUserId);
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
    const [userA, userB] = canonicalUserPair(creatorUserId, redeemerUserId);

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
       SET status = 'redeemed'
       WHERE id = $1`,
      [invite.id],
    );

    return {
      connectionId,
      conversationId,
      partnerId: redeemerUserId,
      createdAt: new Date(),
    };
  });

  await recordSecurityEvent(creatorUserId, null, "connection.created", {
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
}

/** Creator rejects a pending partner request. */
export async function rejectInvitation(creatorUserId: string, invitationId: string) {
  const result = await pool.query(
    `UPDATE connection_invitations
     SET status = 'revoked'
     WHERE id = $1 AND creator_user_id = $2 AND status = 'pending_acceptance'
     RETURNING id, redeemed_by_user_id`,
    [invitationId, creatorUserId],
  );
  if (!result.rowCount) {
    throw new AppError(ErrorCodes.INVITE_INVALID, "No pending connection request to reject.", 400);
  }
  const row = result.rows[0];
  await recordSecurityEvent(creatorUserId, null, "connection.request_rejected", {
    invitation_id: row.id,
  });
  if (row.redeemed_by_user_id) {
    await recordSecurityEvent(row.redeemed_by_user_id, null, "connection.request_rejected", {
      invitation_id: row.id,
    });
  }
  return { rejected: true };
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
