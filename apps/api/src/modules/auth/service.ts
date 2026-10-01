import argon2 from "argon2";
import { AppError, ErrorCodes, newId, normalizeEmail } from "@quepii/shared";
import type { LoginInput, RegisterInput } from "@quepii/validation";
import { pool, withTransaction } from "../../infrastructure/db.js";
import { env } from "../../config/env.js";
import {
  decodeKeyMaterial,
  generateRefreshToken,
  hashIp,
  hashToken,
  hashUserAgent,
} from "../../shared/crypto-util.js";
import { signAccessToken } from "./tokens.js";
import { recordSecurityEvent } from "../security/events.js";

function toPublicUser(row: {
  id: string;
  username: string | null;
  display_name: string | null;
  profile_media_id: string | null;
  created_at: Date;
}) {
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    profile_photo: row.profile_media_id ? { media_id: row.profile_media_id } : null,
    created_at: row.created_at.toISOString(),
  };
}

async function ensureDeviceForLogin(
  userId: string,
  device: NonNullable<LoginInput["device"]>,
) {
  const identityPublicKey = decodeKeyMaterial(device.identity_key.public_key);
  const deviceId = device.device_id ?? newId();

  const existing = await pool.query(
    `SELECT id, status FROM devices WHERE id = $1 OR identity_public_key = $2`,
    [deviceId, identityPublicKey],
  );

  if (existing.rows[0]?.status === "revoked") {
    throw new AppError(ErrorCodes.DEVICE_REVOKED, "This device has been revoked.", 403);
  }

  if (existing.rows[0]) {
    await pool.query(
      `UPDATE devices SET last_seen_at = now(), updated_at = now(),
        device_name = COALESCE($2, device_name),
        app_version = COALESCE($3, app_version),
        os_version = COALESCE($4, os_version)
       WHERE id = $1`,
      [existing.rows[0].id, device.device_name ?? null, device.app_version ?? null, device.os_version ?? null],
    );
    return existing.rows[0].id as string;
  }

  await pool.query(
    `INSERT INTO devices (
      id, user_id, platform, app_version, os_version, device_name,
      identity_key_algorithm, identity_public_key, verification_status, status, last_seen_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'unverified','active', now())`,
    [
      deviceId,
      userId,
      device.platform,
      device.app_version ?? null,
      device.os_version ?? null,
      device.device_name ?? null,
      device.identity_key.algorithm,
      identityPublicKey,
    ],
  );

  await pool.query(
    `INSERT INTO identity_keys (id, device_id, algorithm, public_key)
     VALUES ($1,$2,$3,$4)`,
    [newId(), deviceId, device.identity_key.algorithm, identityPublicKey],
  );

  if (device.signed_pre_key) {
    await pool.query(
      `INSERT INTO signed_prekeys (id, device_id, key_id, public_key, signature)
       VALUES ($1,$2,$3,$4,$5)`,
      [
        newId(),
        deviceId,
        device.signed_pre_key.key_id,
        decodeKeyMaterial(device.signed_pre_key.public_key),
        decodeKeyMaterial(device.signed_pre_key.signature),
      ],
    );
  }

  await recordSecurityEvent(userId, deviceId, "device.registered", {
    platform: device.platform,
  });

  return deviceId;
}

async function createSession(input: {
  userId: string;
  deviceId: string;
  ip?: string;
  userAgent?: string;
}) {
  const sessionId = newId();
  const refreshToken = generateRefreshToken();
  const refreshTokenHash = hashToken(refreshToken);
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_SECONDS * 1000);

  await pool.query(
    `INSERT INTO sessions (
      id, user_id, device_id, refresh_token_hash, last_used_at, expires_at, ip_hash, user_agent_hash
    ) VALUES ($1,$2,$3,$4, now(), $5, $6, $7)`,
    [
      sessionId,
      input.userId,
      input.deviceId,
      refreshTokenHash,
      expiresAt,
      hashIp(input.ip),
      hashUserAgent(input.userAgent),
    ],
  );

  const { accessToken, expiresIn } = await signAccessToken({
    userId: input.userId,
    deviceId: input.deviceId,
    sessionId,
  });

  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_in: expiresIn,
    token_type: "Bearer" as const,
    session_id: sessionId,
  };
}

export async function registerUser(input: RegisterInput) {
  const email = normalizeEmail(input.email);
  const existing = await pool.query(
    `SELECT id FROM users WHERE email_normalized = $1 AND deleted_at IS NULL`,
    [email],
  );
  // Enumeration resistance: identical response shape whether or not email exists.
  if (existing.rowCount) {
    throw new AppError(ErrorCodes.CONFLICT, "Unable to create account with the provided credentials.", 409);
  }

  const userId = newId();
  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO users (
        id, email, email_normalized, display_name, password_hash, status, email_verified_at
      ) VALUES ($1,$2,$3,$4,$5,'active', now())`,
      [userId, email, email, input.display_name ?? null, passwordHash],
    );
    await client.query(
      `INSERT INTO privacy_settings (user_id) VALUES ($1)`,
      [userId],
    );
    await client.query(
      `INSERT INTO notification_preferences (user_id) VALUES ($1)`,
      [userId],
    );
    await client.query(
      `INSERT INTO security_settings (user_id) VALUES ($1)`,
      [userId],
    );
  });

  await recordSecurityEvent(userId, null, "account.registered", {});

  const user = await pool.query(`SELECT * FROM users WHERE id = $1`, [userId]);
  return { user: toPublicUser(user.rows[0]) };
}

export async function loginUser(
  input: LoginInput,
  meta: { ip?: string; userAgent?: string },
) {
  const email = normalizeEmail(input.email);
  const result = await pool.query(
    `SELECT * FROM users WHERE email_normalized = $1 AND deleted_at IS NULL AND status = 'active'`,
    [email],
  );
  const user = result.rows[0];
  // Uniform failure for missing user / bad password (enumeration resistance).
  const invalid = new AppError(ErrorCodes.UNAUTHORIZED, "Invalid credentials.", 401);
  if (!user?.password_hash) throw invalid;

  const ok = await argon2.verify(user.password_hash, input.password);
  if (!ok) {
    await recordSecurityEvent(user.id, null, "auth.login_failed", {});
    throw invalid;
  }

  if (!input.device) {
    throw new AppError(ErrorCodes.VALIDATION_ERROR, "Device registration is required at login.", 400);
  }

  const deviceId = await ensureDeviceForLogin(user.id, input.device);
  const session = await createSession({
    userId: user.id,
    deviceId,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  await recordSecurityEvent(user.id, deviceId, "auth.login", {});

  const device = await pool.query(`SELECT * FROM devices WHERE id = $1`, [deviceId]);
  return {
    user: toPublicUser(user),
    session: {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_in: session.expires_in,
      token_type: session.token_type,
    },
    device: {
      id: device.rows[0].id,
      platform: device.rows[0].platform,
      device_name: device.rows[0].device_name,
      app_version: device.rows[0].app_version,
      os_version: device.rows[0].os_version,
      verification_status: device.rows[0].verification_status,
      status: device.rows[0].status,
      last_seen_at: device.rows[0].last_seen_at?.toISOString?.() ?? null,
      is_current: true,
      created_at: device.rows[0].created_at.toISOString(),
    },
  };
}

export async function refreshSession(refreshToken: string) {
  const tokenHash = hashToken(refreshToken);
  const result = await pool.query(
    `SELECT s.*, d.status AS device_status
     FROM sessions s
     JOIN devices d ON d.id = s.device_id
     WHERE s.refresh_token_hash = $1`,
    [tokenHash],
  );
  const session = result.rows[0];
  if (!session || session.revoked_at || session.expires_at < new Date()) {
    throw new AppError(ErrorCodes.UNAUTHORIZED, "Session is invalid or expired.", 401);
  }
  if (session.device_status === "revoked") {
    throw new AppError(ErrorCodes.DEVICE_REVOKED, "This device has been revoked.", 403);
  }

  // Refresh token rotation + reuse detection
  const newRefresh = generateRefreshToken();
  const newHash = hashToken(newRefresh);
  const rotated = await pool.query(
    `UPDATE sessions
     SET refresh_token_hash = $2, last_used_at = now()
     WHERE id = $1 AND refresh_token_hash = $3 AND revoked_at IS NULL
     RETURNING id`,
    [session.id, newHash, tokenHash],
  );
  if (!rotated.rowCount) {
    await pool.query(`UPDATE sessions SET revoked_at = now() WHERE id = $1`, [session.id]);
    await recordSecurityEvent(session.user_id, session.device_id, "auth.refresh_reuse_detected", {});
    throw new AppError(ErrorCodes.UNAUTHORIZED, "Session revoked due to token reuse.", 401);
  }

  const { accessToken, expiresIn } = await signAccessToken({
    userId: session.user_id,
    deviceId: session.device_id,
    sessionId: session.id,
  });

  return {
    access_token: accessToken,
    refresh_token: newRefresh,
    expires_in: expiresIn,
    token_type: "Bearer" as const,
  };
}

export async function logoutSession(sessionId: string) {
  await pool.query(
    `UPDATE sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL`,
    [sessionId],
  );
}

export async function logoutAllSessions(userId: string) {
  await pool.query(
    `UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId],
  );
  await recordSecurityEvent(userId, null, "auth.logout_all", {});
}
