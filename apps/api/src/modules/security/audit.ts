import { newId } from "@quepii/shared";
import { pool } from "../../infrastructure/db.js";

/**
 * Audit trail for sensitive administrative/security actions.
 * Never store message plaintext / tokens / private keys in metadata.
 */
export async function recordAuditEvent(input: {
  actorUserId: string | null;
  actorDeviceId?: string | null;
  action: string;
  resourceType?: string | null;
  resourceId?: string | null;
  requestId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  await pool.query(
    `INSERT INTO audit_events (
       id, actor_user_id, actor_device_id, action, resource_type, resource_id, request_id, metadata
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
    [
      newId(),
      input.actorUserId,
      input.actorDeviceId ?? null,
      input.action,
      input.resourceType ?? null,
      input.resourceId ?? null,
      input.requestId ?? null,
      JSON.stringify(sanitizeAuditMetadata(input.metadata ?? {})),
    ],
  );
}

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
]);

function sanitizeAuditMetadata(meta: Record<string, unknown>): Record<string, unknown> {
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
