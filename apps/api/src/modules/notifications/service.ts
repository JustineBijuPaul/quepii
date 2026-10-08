import { createHash } from "node:crypto";
import { AppError, ErrorCodes, newId } from "@quepii/shared";
import type { RegisterPushDeviceInput } from "@quepii/validation";
import { pool } from "../../infrastructure/db.js";
import { redis } from "../../infrastructure/redis.js";
import { hub } from "../../ws/hub.js";
import { recordSecurityEvent } from "../security/events.js";

export type PushEventType =
  | "NEW_MESSAGE"
  | "CALL_INCOMING"
  | "CALL_MISSED"
  | "SNAP_RECEIVED"
  | "SECURITY_ALERT"
  | "DEVICE_LOGIN";

/**
 * Minimal push payload — never includes message plaintext / media / URLs.
 * Provider delivery is pluggable; without credentials we record to Redis for tests.
 */
export interface MinimalPushPayload {
  type: PushEventType;
  conversation_id?: string;
  message_id?: string;
  call_id?: string;
  /** Privacy-safe category. Never a transcript or audio. */
  content_hint?: "voice_note" | "snap";
}

function providerForPlatform(platform: string, explicit?: string) {
  if (explicit) return explicit;
  if (platform === "ios") return "apns";
  if (platform === "web") return "web_push";
  return "fcm";
}

export async function registerPushToken(
  auth: { userId: string; deviceId: string },
  input: RegisterPushDeviceInput,
) {
  const provider = providerForPlatform(input.platform, input.provider);
  // Bind token to authenticated device only — ignore client-supplied ownership.
  await pool.query(
    `UPDATE device_push_tokens SET revoked_at = now()
     WHERE device_id = $1 AND revoked_at IS NULL`,
    [auth.deviceId],
  );
  const id = newId();
  await pool.query(
    `INSERT INTO device_push_tokens (id, device_id, provider, token, last_seen_at)
     VALUES ($1,$2,$3,$4, now())`,
    [id, auth.deviceId, provider, input.token],
  );
  await recordSecurityEvent(auth.userId, auth.deviceId, "push.token_registered", {
    provider,
  });
  return { registered: true, provider };
}

export async function revokePushToken(auth: { userId: string; deviceId: string }, tokenId?: string) {
  if (tokenId) {
    await pool.query(
      `UPDATE device_push_tokens SET revoked_at = now()
       WHERE id = $1 AND device_id = $2 AND revoked_at IS NULL`,
      [tokenId, auth.deviceId],
    );
  } else {
    await pool.query(
      `UPDATE device_push_tokens SET revoked_at = now()
       WHERE device_id = $1 AND revoked_at IS NULL`,
      [auth.deviceId],
    );
  }
  return { revoked: true };
}

async function recipientAllowsPush(userId: string) {
  const prefs = await pool.query(
    `SELECT push_enabled, show_preview, privacy_mode FROM notification_preferences WHERE user_id = $1`,
    [userId],
  );
  const row = prefs.rows[0] ?? {
    push_enabled: true,
    show_preview: false,
    privacy_mode: "generic",
  };
  return row;
}

/**
 * Dispatch push only when recipient device is not currently connected via WS.
 * Payload never contains plaintext body.
 */
export async function notifyUserDevices(
  recipientUserId: string,
  payload: MinimalPushPayload,
) {
  const prefs = await recipientAllowsPush(recipientUserId);
  if (!prefs.push_enabled) return { sent: 0 };

  // Privacy modes: full still does NOT include body — only slightly richer type label.
  const privacyMode = prefs.privacy_mode ?? (prefs.show_preview ? "generic" : "generic");
  if (privacyMode === "hidden") {
    // Still wake app with opaque type only
  }

  const tokens = await pool.query(
    `SELECT t.id, t.token, t.provider, d.id AS device_id, d.status
     FROM device_push_tokens t
     JOIN devices d ON d.id = t.device_id
     WHERE d.user_id = $1 AND d.status = 'active' AND t.revoked_at IS NULL`,
    [recipientUserId],
  );

  let sent = 0;
  for (const row of tokens.rows) {
    // Skip if device currently has live authenticated socket
    if (hub.isDeviceConnected(recipientUserId, row.device_id)) continue;

    const eventId = createHash("sha256")
      .update(
        [
          payload.type,
          payload.message_id ?? "",
          payload.call_id ?? "",
          row.device_id,
          payload.conversation_id ?? "",
        ].join(":"),
      )
      .digest("hex")
      .slice(0, 24);

    // Idempotency: skip if this event was already queued/sent for this device.
    const dedupeKey = `push:dedupe:${eventId}`;
    const first = await redis.set(dedupeKey, "1", "EX", 86_400, "NX");
    if (first !== "OK") continue;

    const safePayload = {
      type: payload.type,
      conversation_id: payload.conversation_id,
      message_id: payload.message_id,
      call_id: payload.call_id,
      event_id: eventId,
      // Never: body, preview text, sender display name in hidden/generic
      title: privacyMode === "hidden" ? undefined : "Quepii",
      body:
        privacyMode === "hidden"
          ? undefined
            : payload.type === "CALL_INCOMING"
            ? "Incoming call"
            : payload.content_hint === "voice_note"
              ? "New voice message"
              : payload.content_hint === "snap"
                ? "New snap"
                : "New message",
    };

    // Worker resolves the provider token from Postgres by token_id.
    // Never put raw push tokens (or message plaintext) into Redis outbox.
    const fingerprint = createHash("sha256").update(String(row.token)).digest("hex").slice(0, 12);
    await redis.lpush(
      "push:outbox",
      JSON.stringify({
        at: new Date().toISOString(),
        provider: row.provider,
        token_id: row.id,
        device_id: row.device_id,
        token_fp: fingerprint,
        event_id: eventId,
        attempts: 0,
        payload: safePayload,
      }),
    );
    await redis.ltrim("push:outbox", 0, 999);
    sent += 1;
  }
  return { sent };
}

export async function assertNoPlaintextInRecentPush(sentinel: string) {
  const items = await redis.lrange("push:outbox", 0, 50);
  for (const item of items) {
    if (item.includes(sentinel)) {
      throw new AppError(ErrorCodes.INTERNAL_ERROR, "Plaintext leakage in push outbox", 500);
    }
  }
  return true;
}
