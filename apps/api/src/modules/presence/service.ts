import { AppError, ErrorCodes } from "@quepii/shared";
import { pool } from "../../infrastructure/db.js";
import { redis } from "../../infrastructure/redis.js";
import { hub } from "../../ws/hub.js";
import { wsEnvelope } from "@quepii/protocol";
import { isBlockedEitherWay } from "../blocks/service.js";

const PRESENCE_TTL_SECONDS = 90;
const TYPING_TTL_SECONDS = 6;

export type PresenceState = "online" | "away" | "offline" | "in_call";

function presenceKey(userId: string) {
  return `presence:user:${userId}`;
}

function devicePresenceKey(userId: string, deviceId: string) {
  return `presence:device:${userId}:${deviceId}`;
}

async function partnerIdFor(userId: string): Promise<string | null> {
  const me = await pool.query(`SELECT active_connection_id FROM users WHERE id = $1`, [userId]);
  const connectionId = me.rows[0]?.active_connection_id as string | undefined;
  if (!connectionId) return null;
  const conn = await pool.query(
    `SELECT user_a_id, user_b_id, status FROM connections WHERE id = $1`,
    [connectionId],
  );
  const row = conn.rows[0];
  if (!row || row.status !== "connected") return null;
  return row.user_a_id === userId ? row.user_b_id : row.user_a_id;
}

async function canShareOnline(userId: string): Promise<boolean> {
  const settings = await pool.query(
    `SELECT online_status FROM privacy_settings WHERE user_id = $1`,
    [userId],
  );
  return settings.rows[0]?.online_status !== false;
}

export async function setDevicePresence(
  userId: string,
  deviceId: string,
  state: PresenceState,
) {
  if (state === "offline") {
    await redis.del(devicePresenceKey(userId, deviceId));
  } else {
    await redis.set(devicePresenceKey(userId, deviceId), state, "EX", PRESENCE_TTL_SECONDS);
  }

  // Aggregate across devices: in_call > online > away > offline
  const pattern = `presence:device:${userId}:*`;
  const keys = await redis.keys(pattern);
  let aggregate: PresenceState = "offline";
  for (const key of keys) {
    const v = (await redis.get(key)) as PresenceState | null;
    if (v === "in_call") {
      aggregate = "in_call";
      break;
    }
    if (v === "online") aggregate = "online";
    else if (v === "away" && aggregate === "offline") aggregate = "away";
  }
  if (aggregate === "offline") {
    await redis.del(presenceKey(userId));
  } else {
    await redis.set(presenceKey(userId), aggregate, "EX", PRESENCE_TTL_SECONDS);
  }

  if (!(await canShareOnline(userId))) return aggregate;

  const partnerId = await partnerIdFor(userId);
  if (partnerId && !(await isBlockedEitherWay(userId, partnerId))) {
    hub.publishToUser(
      partnerId,
      wsEnvelope("presence", {
        state: aggregate,
        // Minimal metadata — no IP / device details
      }),
    );
  }
  return aggregate;
}

export async function touchPresence(userId: string, deviceId: string) {
  const existing = await redis.get(devicePresenceKey(userId, deviceId));
  await setDevicePresence(userId, deviceId, (existing as PresenceState) || "online");
}

export async function getPartnerPresence(userId: string) {
  const partnerId = await partnerIdFor(userId);
  if (!partnerId) {
    throw new AppError(ErrorCodes.PRESENCE_NOT_AUTHORIZED, "No active partner connection.", 403);
  }
  if (await isBlockedEitherWay(userId, partnerId)) {
    throw new AppError(ErrorCodes.BLOCKED, "Action not permitted.", 403);
  }
  if (!(await canShareOnline(partnerId))) {
    return { state: "offline" as const, shared: false };
  }
  const state = ((await redis.get(presenceKey(partnerId))) as PresenceState | null) ?? "offline";
  return { state, shared: true };
}

export async function setTyping(userId: string, deviceId: string, active: boolean) {
  const privacy = await pool.query(
    `SELECT typing_indicators FROM privacy_settings WHERE user_id = $1`,
    [userId],
  );
  if (privacy.rows[0]?.typing_indicators === false) return;

  // Rate limit typing floods
  const rl = `rl:typing:${userId}`;
  const count = await redis.incr(rl);
  if (count === 1) await redis.expire(rl, 2);
  if (count > 8) return;

  const partnerId = await partnerIdFor(userId);
  if (!partnerId) return;

  if (active) {
    await redis.set(`typing:${userId}`, "1", "EX", TYPING_TTL_SECONDS);
  } else {
    await redis.del(`typing:${userId}`);
  }

  hub.publishToUser(
    partnerId,
    wsEnvelope("typing", {
      state: active ? "start" : "stop",
    }),
  );
  void deviceId;
}
