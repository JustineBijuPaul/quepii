import { newId } from "@quepii/shared";
import { pool } from "../../infrastructure/db.js";

const REDACT_KEYS = new Set([
  "password",
  "token",
  "access_token",
  "refresh_token",
  "authorization",
  "cookie",
  "ciphertext",
  "private_key",
  "secret",
  "credential",
  "body",
  "plaintext",
]);

function sanitizeMetadata(meta: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (REDACT_KEYS.has(k.toLowerCase())) {
      out[k] = "[REDACTED]";
      continue;
    }
    if (typeof v === "string" && v.length > 500) {
      out[k] = `${v.slice(0, 64)}…`;
      continue;
    }
    out[k] = v;
  }
  return out;
}

/** Security events are auditable metadata — never log private content. */
export async function recordSecurityEvent(
  userId: string,
  deviceId: string | null,
  eventType: string,
  metadata: Record<string, unknown>,
) {
  await pool.query(
    `INSERT INTO security_events (id, user_id, device_id, event_type, metadata)
     VALUES ($1,$2,$3,$4,$5::jsonb)`,
    [newId(), userId, deviceId, eventType, JSON.stringify(sanitizeMetadata(metadata))],
  );
}

export async function listOwnSecurityEvents(userId: string, limit = 50) {
  const result = await pool.query(
    `SELECT id, event_type, metadata, created_at, device_id
     FROM security_events WHERE user_id = $1
     ORDER BY created_at DESC LIMIT $2`,
    [userId, Math.min(limit, 100)],
  );
  return {
    events: result.rows.map((r) => ({
      event_id: r.id,
      event_type: r.event_type,
      metadata: r.metadata,
      device_id: r.device_id,
      created_at: r.created_at.toISOString(),
    })),
  };
}
