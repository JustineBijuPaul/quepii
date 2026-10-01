import { newId } from "@quepii/shared";
import { pool } from "../../infrastructure/db.js";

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
    [newId(), userId, deviceId, eventType, JSON.stringify(metadata)],
  );
}
