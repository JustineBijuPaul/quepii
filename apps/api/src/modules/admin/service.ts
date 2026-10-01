import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import { AppError, ErrorCodes, newId } from "@quepii/shared";
import { pool } from "../../infrastructure/db.js";
import { redis } from "../../infrastructure/redis.js";
import { hub } from "../../ws/hub.js";
import { recordAuditEvent } from "../security/audit.js";
import { signAdminAccessToken } from "./tokens.js";
import type { AdminRole } from "./rbac.js";

const ADMIN_SESSION_TTL_SECONDS = 900; // 15 minutes privileged session
const STEP_UP_TTL_MS = 15 * 60 * 1000;

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest();
}

export async function ensureBootstrapAdmin() {
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL;
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD;
  if (!email || !password || password.length < 16) return;
  const existing = await pool.query(`SELECT 1 FROM admin_accounts LIMIT 1`);
  if (existing.rowCount) return;
  const id = newId();
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  await pool.query(
    `INSERT INTO admin_accounts (id, email, email_normalized, password_hash, role, mfa_required)
     VALUES ($1,$2,$3,$4,'super_admin', true)`,
    [id, email.trim(), normalizeEmail(email), passwordHash],
  );
}

export async function adminLogin(email: string, password: string) {
  const result = await pool.query(
    `SELECT id, password_hash, role, status FROM admin_accounts WHERE email_normalized = $1`,
    [normalizeEmail(email)],
  );
  const row = result.rows[0];
  // Uniform failure
  if (!row || row.status !== "active") {
    throw new AppError(ErrorCodes.UNAUTHORIZED, "Invalid admin credentials.", 401);
  }
  const ok = await argon2.verify(row.password_hash, password);
  if (!ok) {
    throw new AppError(ErrorCodes.UNAUTHORIZED, "Invalid admin credentials.", 401);
  }

  const sessionId = newId();
  const rawRefresh = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000);
  // Privileged mutations require explicit step-up (password re-auth), not login alone.
  await pool.query(
    `INSERT INTO admin_sessions (id, admin_id, token_hash, expires_at, step_up_until)
     VALUES ($1,$2,$3,$4,NULL)`,
    [sessionId, row.id, hashToken(rawRefresh), expiresAt],
  );

  const { accessToken, expiresIn } = await signAdminAccessToken({
    adminId: row.id,
    role: row.role as AdminRole,
    sessionId,
    ttlSeconds: ADMIN_SESSION_TTL_SECONDS,
  });

  await recordAuditEvent({
    actorUserId: null,
    action: "admin.login",
    resourceType: "admin_account",
    resourceId: row.id,
    metadata: { role: row.role },
  });

  return {
    access_token: accessToken,
    expires_in: expiresIn,
    role: row.role as AdminRole,
    admin_id: row.id,
    // Opaque session handle for logout (not a user refresh token)
    session_handle: rawRefresh,
  };
}

export async function adminStepUp(adminId: string, sessionId: string, password: string) {
  const result = await pool.query(
    `SELECT password_hash, status FROM admin_accounts WHERE id = $1`,
    [adminId],
  );
  const row = result.rows[0];
  if (!row || row.status !== "active") {
    throw new AppError(ErrorCodes.UNAUTHORIZED, "Invalid admin credentials.", 401);
  }
  const ok = await argon2.verify(row.password_hash, password);
  if (!ok) {
    throw new AppError(ErrorCodes.UNAUTHORIZED, "Invalid admin credentials.", 401);
  }
  const stepUpUntil = new Date(Date.now() + STEP_UP_TTL_MS);
  await pool.query(`UPDATE admin_sessions SET step_up_until = $2, last_seen_at = now() WHERE id = $1`, [
    sessionId,
    stepUpUntil,
  ]);
  await recordAuditEvent({
    actorUserId: null,
    action: "admin.step_up",
    resourceType: "admin_session",
    resourceId: sessionId,
    metadata: { admin_id: adminId },
  });
  return { step_up_until: stepUpUntil.toISOString() };
}

export async function adminLogout(sessionId: string, adminId: string) {
  await pool.query(
    `UPDATE admin_sessions SET revoked_at = now() WHERE id = $1 AND admin_id = $2 AND revoked_at IS NULL`,
    [sessionId, adminId],
  );
  await recordAuditEvent({
    actorUserId: null,
    action: "admin.logout",
    resourceType: "admin_session",
    resourceId: sessionId,
    metadata: { admin_id: adminId },
  });
  return { revoked: true };
}

/** Ops dashboard — metadata only, no secrets / plaintext. */
export async function getOpsDashboard() {
  let pushDepth = -1;
  try {
    pushDepth = await redis.llen("push:outbox");
  } catch {
    pushDepth = -1;
  }
  const [users, sessions, jobs, reports, maint] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS n FROM users WHERE status = 'active'`),
    pool.query(
      `SELECT COUNT(*)::int AS n FROM sessions WHERE revoked_at IS NULL AND expires_at > now()`,
    ),
    pool.query(
      `SELECT status, COUNT(*)::int AS n FROM deletion_jobs GROUP BY status`,
    ),
    pool.query(`SELECT COUNT(*)::int AS n FROM reports WHERE status = 'open'`),
    pool.query(`SELECT value FROM system_settings WHERE key = 'maintenance_mode'`),
  ]);
  const jobCounts: Record<string, number> = {};
  for (const r of jobs.rows) jobCounts[r.status] = r.n;
  return {
    active_users: users.rows[0]?.n ?? 0,
    active_sessions: sessions.rows[0]?.n ?? 0,
    ws_local_connections: hub.connectedCount(),
    push_outbox_depth: pushDepth,
    deletion_jobs: jobCounts,
    open_reports: reports.rows[0]?.n ?? 0,
    maintenance_mode: Boolean(maint.rows[0]?.value?.enabled),
    note: "Dashboard exposes operational metadata only — never private message content.",
  };
}

export async function listSecurityEventsAdmin(limit = 50) {
  const result = await pool.query(
    `SELECT id, user_id, device_id, event_type, metadata, created_at
     FROM security_events ORDER BY created_at DESC LIMIT $1`,
    [Math.min(limit, 200)],
  );
  return {
    events: result.rows.map((r) => ({
      event_id: r.id,
      user_id: r.user_id,
      device_id: r.device_id,
      event_type: r.event_type,
      metadata: r.metadata,
      created_at: r.created_at.toISOString(),
    })),
  };
}

export async function getAccountMetadata(userId: string) {
  const result = await pool.query(
    `SELECT id, username, status, email_verified_at, created_at, deleted_at, active_connection_id
     FROM users WHERE id = $1`,
    [userId],
  );
  const u = result.rows[0];
  if (!u) throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Account not found.", 404);
  const devices = await pool.query(
    `SELECT id, platform, device_name, status, verification_status, last_seen_at, created_at
     FROM devices WHERE user_id = $1 ORDER BY created_at DESC`,
    [userId],
  );
  const sessions = await pool.query(
    `SELECT COUNT(*)::int AS n FROM sessions
     WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()`,
    [userId],
  );
  return {
    user_id: u.id,
    username: u.username,
    status: u.status,
    email_verified: Boolean(u.email_verified_at),
    created_at: u.created_at.toISOString(),
    deleted_at: u.deleted_at?.toISOString() ?? null,
    active_connection_id: u.active_connection_id,
    active_session_count: sessions.rows[0]?.n ?? 0,
    devices: devices.rows.map((d) => ({
      device_id: d.id,
      platform: d.platform,
      device_name: d.device_name,
      status: d.status,
      verification_status: d.verification_status,
      last_seen_at: d.last_seen_at?.toISOString() ?? null,
      created_at: d.created_at.toISOString(),
    })),
  };
}

export async function suspendAccount(adminId: string, userId: string, requestId?: string) {
  const result = await pool.query(
    `UPDATE users SET status = 'suspended', updated_at = now()
     WHERE id = $1 AND status = 'active' RETURNING id`,
    [userId],
  );
  if (!result.rowCount) {
    throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Account not found or not active.", 404);
  }
  await pool.query(
    `UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId],
  );
  hub.revokeUser(userId);
  await recordAuditEvent({
    actorUserId: null,
    action: "admin.account.suspend",
    resourceType: "user",
    resourceId: userId,
    requestId,
    metadata: { admin_id: adminId },
  });
  return { suspended: true };
}

export async function restoreAccount(adminId: string, userId: string, requestId?: string) {
  const result = await pool.query(
    `UPDATE users SET status = 'active', updated_at = now()
     WHERE id = $1 AND status = 'suspended' RETURNING id`,
    [userId],
  );
  if (!result.rowCount) {
    throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Suspended account not found.", 404);
  }
  await recordAuditEvent({
    actorUserId: null,
    action: "admin.account.restore",
    resourceType: "user",
    resourceId: userId,
    requestId,
    metadata: { admin_id: adminId },
  });
  return { restored: true };
}

export async function adminRevokeDevice(adminId: string, deviceId: string, requestId?: string) {
  const owned = await pool.query(`SELECT id, user_id FROM devices WHERE id = $1`, [deviceId]);
  if (!owned.rowCount) {
    throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Device not found.", 404);
  }
  const userId = owned.rows[0].user_id as string;
  await pool.query(
    `UPDATE devices SET status = 'revoked', verification_status = 'revoked',
     revoked_at = now(), updated_at = now() WHERE id = $1`,
    [deviceId],
  );
  await pool.query(
    `UPDATE sessions SET revoked_at = now() WHERE device_id = $1 AND revoked_at IS NULL`,
    [deviceId],
  );
  hub.revokeDevice(userId, deviceId);
  await recordAuditEvent({
    actorUserId: null,
    action: "admin.device.revoke",
    resourceType: "device",
    resourceId: deviceId,
    requestId,
    metadata: { admin_id: adminId, user_id: userId },
  });
  return { revoked: true };
}

export async function setMaintenanceMode(
  adminId: string,
  enabled: boolean,
  message: string,
  requestId?: string,
) {
  await pool.query(
    `INSERT INTO system_settings (key, value, updated_at, updated_by_admin_id)
     VALUES ('maintenance_mode', $1::jsonb, now(), $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value,
       updated_at = now(), updated_by_admin_id = EXCLUDED.updated_by_admin_id`,
    [JSON.stringify({ enabled, message }), adminId],
  );
  await recordAuditEvent({
    actorUserId: null,
    action: enabled ? "admin.maintenance.enable" : "admin.maintenance.disable",
    resourceType: "system_settings",
    resourceId: null,
    requestId,
    metadata: { admin_id: adminId, enabled },
  });
  return { maintenance_mode: enabled, message };
}

export async function isMaintenanceEnabled(): Promise<boolean> {
  const result = await pool.query(`SELECT value FROM system_settings WHERE key = 'maintenance_mode'`);
  return Boolean(result.rows[0]?.value?.enabled);
}

export async function listFeatureFlags() {
  const result = await pool.query(
    `SELECT key, enabled, description, updated_at FROM feature_flags ORDER BY key`,
  );
  return {
    flags: result.rows.map((r) => ({
      key: r.key,
      enabled: r.enabled,
      description: r.description,
      updated_at: r.updated_at.toISOString(),
    })),
  };
}

export async function setFeatureFlag(
  adminId: string,
  key: string,
  enabled: boolean,
  requestId?: string,
) {
  const result = await pool.query(
    `UPDATE feature_flags SET enabled = $2, updated_at = now(), updated_by_admin_id = $3
     WHERE key = $1 RETURNING key, enabled`,
    [key, enabled, adminId],
  );
  if (!result.rowCount) {
    throw new AppError(ErrorCodes.RESOURCE_NOT_FOUND, "Feature flag not found.", 404);
  }
  await recordAuditEvent({
    actorUserId: null,
    action: "admin.feature_flag.update",
    resourceType: "feature_flag",
    resourceId: null,
    requestId,
    metadata: { admin_id: adminId, key, enabled },
  });
  return { key, enabled };
}

export async function listAuditEvents(limit = 50) {
  const result = await pool.query(
    `SELECT id, actor_user_id, actor_device_id, action, resource_type, resource_id,
            request_id, metadata, created_at
     FROM audit_events ORDER BY created_at DESC LIMIT $1`,
    [Math.min(limit, 200)],
  );
  return {
    events: result.rows.map((r) => ({
      audit_id: r.id,
      actor_user_id: r.actor_user_id,
      actor_device_id: r.actor_device_id,
      action: r.action,
      resource_type: r.resource_type,
      resource_id: r.resource_id,
      request_id: r.request_id,
      metadata: r.metadata,
      created_at: r.created_at.toISOString(),
    })),
  };
}
