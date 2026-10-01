import { createHmac, randomBytes } from "node:crypto";
import { AppError, ErrorCodes, newId } from "@quepii/shared";
import type { CreateCallInput } from "@quepii/validation";
import { env } from "../../config/env.js";
import { pool, withTransaction } from "../../infrastructure/db.js";
import { hub } from "../../ws/hub.js";
import { wsEnvelope } from "@quepii/protocol";
import { setDevicePresence } from "../presence/service.js";
import { notifyUserDevices } from "../notifications/service.js";
import { recordSecurityEvent } from "../security/events.js";
import { assertNotBlocked } from "../blocks/service.js";

async function activeConnection(userId: string) {
  const result = await pool.query(
    `SELECT c.id AS connection_id, c.user_a_id, c.user_b_id, conv.id AS conversation_id
     FROM users u
     JOIN connections c ON c.id = u.active_connection_id AND c.status = 'connected'
     JOIN conversations conv ON conv.connection_id = c.id
     WHERE u.id = $1`,
    [userId],
  );
  if (!result.rows[0]) {
    throw new AppError(ErrorCodes.CALL_UNAVAILABLE, "No active partner connection.", 403);
  }
  return result.rows[0] as {
    connection_id: string;
    user_a_id: string;
    user_b_id: string;
    conversation_id: string;
  };
}

async function loadAuthorizedCall(callId: string, userId: string) {
  const result = await pool.query(
    `SELECT calls.*, c.user_a_id, c.user_b_id
     FROM calls
     JOIN connections c ON c.id = calls.connection_id
     WHERE calls.id = $1`,
    [callId],
  );
  const call = result.rows[0];
  if (!call) {
    throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Call not found.", 404);
  }
  if (call.user_a_id !== userId && call.user_b_id !== userId) {
    throw new AppError(ErrorCodes.CALL_NOT_AUTHORIZED, "Not authorized for this call.", 403);
  }
  return call;
}

export async function createCall(
  auth: { userId: string; deviceId: string },
  input: CreateCallInput,
) {
  const conn = await activeConnection(auth.userId);
  const partnerId = conn.user_a_id === auth.userId ? conn.user_b_id : conn.user_a_id;
  await assertNotBlocked(auth.userId, partnerId);

  if (input.callee_device_id) {
    const device = await pool.query(
      `SELECT id, user_id, status FROM devices WHERE id = $1`,
      [input.callee_device_id],
    );
    if (!device.rows[0] || device.rows[0].user_id !== partnerId || device.rows[0].status !== "active") {
      throw new AppError(ErrorCodes.CALL_UNAVAILABLE, "Callee device unavailable.", 404);
    }
  }

  const callId = newId();
  await pool.query(
    `INSERT INTO calls (id, connection_id, initiator_device_id, callee_device_id, call_type, status)
     VALUES ($1,$2,$3,$4,$5,'ringing')`,
    [callId, conn.connection_id, auth.deviceId, input.callee_device_id ?? null, input.call_type],
  );

  await setDevicePresence(auth.userId, auth.deviceId, "in_call");

  hub.publishToUser(
    partnerId,
    wsEnvelope("call.signal", {
      call_id: callId,
      action: "incoming",
      call_type: input.call_type,
      from_device_id: auth.deviceId,
    }),
  );

  await notifyUserDevices(partnerId, {
    type: "CALL_INCOMING",
    call_id: callId,
    conversation_id: conn.conversation_id,
  });

  await recordSecurityEvent(auth.userId, auth.deviceId, "call.created", { call_id: callId });
  return { call_id: callId, status: "ringing" as const, call_type: input.call_type };
}

export async function signalCall(
  auth: { userId: string; deviceId: string },
  callId: string,
  action: "offer" | "answer" | "ice" | "end" | "reject",
  payload: Record<string, unknown>,
) {
  const call = await loadAuthorizedCall(callId, auth.userId);
  if (["ended", "missed", "rejected", "failed"].includes(call.status) && action !== "end") {
    throw new AppError(ErrorCodes.CALL_INVALID_STATE, "Call is no longer active.", 409);
  }

  const partnerId = call.user_a_id === auth.userId ? call.user_b_id : call.user_a_id;

  if (action === "offer") {
    await pool.query(`UPDATE calls SET status = 'ringing' WHERE id = $1`, [callId]);
  } else if (action === "answer") {
    await pool.query(
      `UPDATE calls SET status = 'active', started_at = COALESCE(started_at, now()),
        callee_device_id = COALESCE(callee_device_id, $2) WHERE id = $1`,
      [callId, auth.deviceId],
    );
    await setDevicePresence(auth.userId, auth.deviceId, "in_call");
  } else if (action === "reject") {
    await pool.query(
      `UPDATE calls SET status = 'rejected', ended_at = now(), end_reason = 'rejected' WHERE id = $1`,
      [callId],
    );
  } else if (action === "end") {
    await pool.query(
      `UPDATE calls SET status = CASE WHEN status = 'ringing' THEN 'missed' ELSE 'ended' END,
        ended_at = now(), end_reason = COALESCE(end_reason, 'ended') WHERE id = $1`,
      [callId],
    );
    await setDevicePresence(auth.userId, auth.deviceId, "online");
  }

  hub.publishToUser(
    partnerId,
    wsEnvelope("call.signal", {
      call_id: callId,
      action,
      from_device_id: auth.deviceId,
      // SDP/ICE are operational signaling — not logged; passed through encrypted WS session.
      ...payload,
    }),
  );

  return { call_id: callId, action, ok: true };
}

export async function listRecentCalls(auth: { userId: string }) {
  const conn = await activeConnection(auth.userId);
  const result = await pool.query(
    `SELECT id, call_type, status, started_at, ended_at, created_at, end_reason
     FROM calls WHERE connection_id = $1
     ORDER BY created_at DESC LIMIT 50`,
    [conn.connection_id],
  );
  return {
    calls: result.rows.map((c) => ({
      call_id: c.id,
      call_type: c.call_type,
      status: c.status,
      started_at: c.started_at?.toISOString?.() ?? null,
      ended_at: c.ended_at?.toISOString?.() ?? null,
      created_at: c.created_at.toISOString(),
      end_reason: c.end_reason,
    })),
  };
}

/**
 * Short-lived TURN credentials (coturn REST/HMAC style) or STUN-only.
 * Permanent TURN secrets never shipped to clients.
 */
export async function getTurnCredentials(auth: { userId: string; deviceId: string }) {
  await activeConnection(auth.userId);
  const ttl = 300;
  const stun = (env.STUN_URLS ?? "stun:stun.l.google.com:19302")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const turnUrls = (env.TURN_URLS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const servers: Array<{ urls: string[]; username?: string; credential?: string }> = [];
  if (stun.length) servers.push({ urls: stun });

  if (turnUrls.length && env.TURN_CREDENTIAL && env.TURN_USERNAME) {
    // Local coturn static credentials — returned only over authenticated API, never baked into clients.
    servers.push({
      urls: turnUrls,
      username: env.TURN_USERNAME,
      credential: env.TURN_CREDENTIAL,
    });
  } else if (turnUrls.length && env.TURN_CREDENTIAL) {
    // coturn REST/HMAC short-lived credentials (shared secret stays server-side).
    const expiry = Math.floor(Date.now() / 1000) + ttl;
    const username = `${expiry}:${auth.userId.slice(0, 8)}:${randomBytes(4).toString("hex")}`;
    const credential = createHmac("sha1", env.TURN_CREDENTIAL).update(username).digest("base64");
    servers.push({ urls: turnUrls, username, credential });
  }

  return { ttl, servers };
}

export async function expireStaleCalls() {
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE calls SET status = 'missed', ended_at = now(), end_reason = 'timeout'
       WHERE status = 'ringing' AND created_at < now() - interval '60 seconds'`,
    );
  });
}
