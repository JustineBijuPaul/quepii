import { AppError, ErrorCodes, newId } from "@quepii/shared";
import type { CreateReportInput } from "@quepii/validation";
import { pool } from "../../infrastructure/db.js";
import { redis } from "../../infrastructure/redis.js";
import { recordSecurityEvent } from "../security/events.js";

/**
 * Reports never auto-upload message plaintext.
 * Optional details are user-authored text only (max 2000).
 * Target must be current/former partner — prevents arbitrary IDOR reporting.
 */
export async function createReport(
  auth: { userId: string; deviceId: string },
  input: CreateReportInput,
) {
  const rlKey = `rl:report:${auth.userId}`;
  const count = await redis.incr(rlKey);
  if (count === 1) await redis.expire(rlKey, 3600);
  if (count > 5) {
    throw new AppError(ErrorCodes.REPORT_RATE_LIMITED, "Too many reports. Try later.", 429);
  }

  let reportedUserId: string | null = null;

  const me = await pool.query(`SELECT active_connection_id FROM users WHERE id = $1`, [
    auth.userId,
  ]);
  if (me.rows[0]?.active_connection_id) {
    const conn = await pool.query(
      `SELECT user_a_id, user_b_id FROM connections WHERE id = $1`,
      [me.rows[0].active_connection_id],
    );
    const c = conn.rows[0];
    if (c) {
      reportedUserId = c.user_a_id === auth.userId ? c.user_b_id : c.user_a_id;
    }
  }

  if (!reportedUserId) {
    const hist = await pool.query(
      `SELECT b.user_id AS partner_id
       FROM connection_members a
       JOIN connection_members b ON a.connection_id = b.connection_id AND b.user_id <> a.user_id
       WHERE a.user_id = $1
       ORDER BY a.connection_id DESC
       LIMIT 1`,
      [auth.userId],
    );
    reportedUserId = (hist.rows[0]?.partner_id as string | undefined) ?? null;
  }

  if (!reportedUserId) {
    throw new AppError(
      ErrorCodes.REPORT_NOT_AUTHORIZED,
      "No reportable partner relationship.",
      403,
    );
  }

  const id = newId();
  const details = [
    input.details?.slice(0, 2000) ?? "",
    input.context?.message_id ? `message_id=${input.context.message_id}` : "",
    input.context?.call_id ? `call_id=${input.context.call_id}` : "",
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 2000);

  await pool.query(
    `INSERT INTO reports (id, reporter_user_id, reported_user_id, reason, details, status)
     VALUES ($1,$2,$3,$4,$5,'open')`,
    [id, auth.userId, reportedUserId, input.reason, details || null],
  );

  await recordSecurityEvent(auth.userId, auth.deviceId, "report.created", {
    report_id: id,
    reason: input.reason,
  });

  return { report_id: id, status: "open" as const };
}
