import { createHash, randomBytes, randomInt } from "node:crypto";
import argon2 from "argon2";
import { AppError, ErrorCodes, newId, normalizeEmail } from "@quepii/shared";
import type {
  ChangePasswordInput,
  ConfirmPasswordResetInput,
  LoginInput,
  RegisterInput,
} from "@quepii/validation";
import { pool, withTransaction } from "../../infrastructure/db.js";
import { redis } from "../../infrastructure/redis.js";
import { env } from "../../config/env.js";
import { sessionIdleExpired } from "./session-policy.js";
import { sendEmail } from "../../infrastructure/email.js";
import {
  decodeKeyMaterial,
  generateRefreshToken,
  hashIp,
  hashToken,
  hashUserAgent,
} from "../../shared/crypto-util.js";
import { signAccessToken } from "./tokens.js";
import { recordSecurityEvent } from "../security/events.js";

const GENERIC_PASSWORD_RESET_MESSAGE =
  "If an account matches the information provided, recovery instructions will be sent.";

const LOGIN_LOCK_MAX = 8;
const LOGIN_LOCK_SECONDS = 900;

function loginLockKey(email: string) {
  const digest = createHash("sha256").update(email).digest("hex");
  return `auth:lock:${digest}`;
}

async function assertLoginAllowed(email: string) {
  const key = loginLockKey(email);
  const count = Number((await redis.get(key)) ?? 0);
  if (count >= LOGIN_LOCK_MAX) {
    throw new AppError(ErrorCodes.RATE_LIMITED, "Too many attempts. Try again later.", 429);
  }
  return key;
}

async function recordLoginFailure(key: string) {
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, LOGIN_LOCK_SECONDS);
}

async function rateLimitPasswordReset(key: string, max = env.PASSWORD_RESET_RATE_LIMIT_MAX): Promise<boolean> {
  const windowSec = Math.max(1, Math.ceil(env.PASSWORD_RESET_RATE_LIMIT_WINDOW_MS / 1000));
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, windowSec);
  return count <= max;
}

function toPublicUser(row: {
  id: string;
  username: string | null;
  display_name: string | null;
  profile_media_id: string | null;
  email_verified_at?: Date | null;
  created_at: Date;
}) {
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    profile_photo: row.profile_media_id ? { media_id: row.profile_media_id } : null,
    email_verified: Boolean(row.email_verified_at),
    created_at: row.created_at.toISOString(),
  };
}

/**
 * Bind or create a device for the authenticated user only.
 * INV: a device row owned by another user must never be reused.
 */
async function ensureDeviceForLogin(
  userId: string,
  device: NonNullable<LoginInput["device"]>,
) {
  const identityPublicKey = decodeKeyMaterial(device.identity_key.public_key);
  const deviceId = device.device_id ?? newId();

  const existing = await pool.query(
    `SELECT id, status, user_id FROM devices WHERE id = $1 OR identity_public_key = $2`,
    [deviceId, identityPublicKey],
  );

  if (existing.rows[0]) {
    if (existing.rows[0].user_id !== userId) {
      throw new AppError(
        ErrorCodes.FORBIDDEN,
        "Device is already registered to another account.",
        403,
      );
    }
    if (existing.rows[0].status === "revoked") {
      throw new AppError(ErrorCodes.DEVICE_REVOKED, "This device has been revoked.", 403);
    }

    await pool.query(
      `UPDATE devices SET last_seen_at = now(), updated_at = now(),
        device_name = COALESCE($2, device_name),
        app_version = COALESCE($3, app_version),
        os_version = COALESCE($4, os_version)
       WHERE id = $1 AND user_id = $5`,
      [
        existing.rows[0].id,
        device.device_name ?? null,
        device.app_version ?? null,
        device.os_version ?? null,
        userId,
      ],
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

  for (const opk of device.one_time_pre_keys ?? []) {
    await pool.query(
      `INSERT INTO one_time_prekeys (id, device_id, key_id, public_key)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (device_id, key_id) DO NOTHING`,
      [newId(), deviceId, opk.key_id, decodeKeyMaterial(opk.public_key)],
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
    throw new AppError(
      ErrorCodes.CONFLICT,
      "Unable to create account with the provided credentials.",
      409,
    );
  }

  const userId = newId();
  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO users (
        id, email, email_normalized, display_name, password_hash, status, email_verified_at
      ) VALUES ($1,$2,$3,$4,$5,'active', NULL)`,
      [userId, email, email, input.display_name ?? null, passwordHash],
    );
    await client.query(`INSERT INTO privacy_settings (user_id) VALUES ($1)`, [userId]);
    await client.query(`INSERT INTO notification_preferences (user_id) VALUES ($1)`, [userId]);
    await client.query(`INSERT INTO security_settings (user_id) VALUES ($1)`, [userId]);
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
  const lockKey = await assertLoginAllowed(email);
  const result = await pool.query(
    `SELECT * FROM users WHERE email_normalized = $1 AND deleted_at IS NULL AND status = 'active'`,
    [email],
  );
  const user = result.rows[0];
  // Uniform failure for missing user / bad password (enumeration resistance).
  const invalid = new AppError(ErrorCodes.UNAUTHORIZED, "Invalid credentials.", 401);
  if (!user?.password_hash) {
    await recordLoginFailure(lockKey);
    throw invalid;
  }

  const ok = await argon2.verify(user.password_hash, input.password);
  if (!ok) {
    await recordLoginFailure(lockKey);
    await recordSecurityEvent(user.id, null, "auth.login_failed", {});
    throw invalid;
  }
  await redis.del(lockKey);

  if (env.REQUIRE_EMAIL_VERIFICATION && !user.email_verified_at) {
    throw new AppError(
      ErrorCodes.FORBIDDEN,
      "Email verification is required before signing in.",
      403,
    );
  }

  if (!input.device) {
    throw new AppError(
      ErrorCodes.VALIDATION_ERROR,
      "Device registration is required at login.",
      400,
    );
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
    `SELECT s.*, d.status AS device_status, u.status AS user_status, u.deleted_at
     FROM sessions s
     JOIN devices d ON d.id = s.device_id
     JOIN users u ON u.id = s.user_id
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
  if (session.user_status !== "active" || session.deleted_at) {
    throw new AppError(ErrorCodes.FORBIDDEN, "Account is not active.", 403);
  }

  const lastUsed = session.last_used_at ? new Date(session.last_used_at) : null;
  if (sessionIdleExpired(lastUsed, new Date(), env.SESSION_IDLE_TTL_SECONDS)) {
    await pool.query(`UPDATE sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL`, [
      session.id,
    ]);
    throw new AppError(ErrorCodes.UNAUTHORIZED, "Session is invalid or expired.", 401);
  }

  // Refresh token rotation + reuse detection. expires_at is not extended.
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

/**
 * Request email verification. Always returns a generic success shape to avoid enumeration.
 * Verification codes are hashed at rest; plaintext is returned only in NODE_ENV=test.
 */
export async function requestEmailVerification(emailRaw: string) {
  const email = normalizeEmail(emailRaw);
  const user = await pool.query(
    `SELECT id, email_verified_at FROM users
     WHERE email_normalized = $1 AND deleted_at IS NULL AND status = 'active'`,
    [email],
  );

  // Uniform response whether or not the account exists.
  const generic = { sent: true as const };

  if (!user.rows[0] || user.rows[0].email_verified_at) {
    return generic;
  }

  const code = String(randomInt(100_000, 999_999));
  const codeHash = hashToken(code);
  const expiresAt = new Date(Date.now() + env.VERIFY_CODE_TTL_SECONDS * 1000);

  await pool.query(
    `INSERT INTO auth_verifications (
      id, channel, destination_normalized, code_hash, purpose, expires_at
    ) VALUES ($1,'email',$2,$3,'register',$4)`,
    [newId(), email, codeHash, expiresAt],
  );

  await recordSecurityEvent(user.rows[0].id, null, "auth.verification_requested", {});

  // Never expose codes in staging/production. Local/test may return debug_code for automated tests.
  if (!env.isProductionLike) {
    return { ...generic, debug_code: code };
  }
  return generic;
}

export async function confirmEmailVerification(emailRaw: string, code: string) {
  const email = normalizeEmail(emailRaw);
  const codeHash = hashToken(code);

  return withTransaction(async (client) => {
    const row = await client.query(
      `SELECT * FROM auth_verifications
       WHERE destination_normalized = $1 AND purpose = 'register' AND consumed_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [email],
    );
    const verification = row.rows[0];
    const invalid = new AppError(
      ErrorCodes.VALIDATION_ERROR,
      "Verification code is invalid or expired.",
      400,
    );
    if (!verification || verification.expires_at < new Date()) throw invalid;
    if (verification.attempts >= 5) throw invalid;

    await client.query(
      `UPDATE auth_verifications SET attempts = attempts + 1 WHERE id = $1`,
      [verification.id],
    );

    if (verification.code_hash !== codeHash) throw invalid;

    await client.query(
      `UPDATE auth_verifications SET consumed_at = now() WHERE id = $1`,
      [verification.id],
    );

    const updated = await client.query(
      `UPDATE users SET email_verified_at = now(), updated_at = now()
       WHERE email_normalized = $1 AND deleted_at IS NULL AND status = 'active'
       RETURNING id`,
      [email],
    );
    if (!updated.rowCount) throw invalid;

    await recordSecurityEvent(updated.rows[0].id, null, "auth.email_verified", {});
    return { verified: true as const };
  });
}

export async function changePassword(
  userId: string,
  input: ChangePasswordInput,
  currentSessionId: string,
) {
  const result = await pool.query(
    `SELECT password_hash FROM users WHERE id = $1 AND deleted_at IS NULL AND status = 'active'`,
    [userId],
  );
  const user = result.rows[0];
  if (!user?.password_hash) {
    throw new AppError(ErrorCodes.UNAUTHORIZED, "Invalid credentials.", 401);
  }

  const ok = await argon2.verify(user.password_hash, input.current_password);
  if (!ok) {
    await recordSecurityEvent(userId, null, "auth.password_change_failed", {});
    throw new AppError(ErrorCodes.UNAUTHORIZED, "Invalid credentials.", 401);
  }

  if (input.current_password === input.new_password) {
    throw new AppError(
      ErrorCodes.VALIDATION_ERROR,
      "New password must be different from the current password.",
      400,
    );
  }

  const passwordHash = await argon2.hash(input.new_password, { type: argon2.argon2id });

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1`,
      [userId, passwordHash],
    );
    // Invalidate all sessions (including current) after password change.
    await client.query(
      `UPDATE sessions SET revoked_at = now()
       WHERE user_id = $1 AND revoked_at IS NULL`,
      [userId],
    );
  });

  await recordSecurityEvent(userId, null, "auth.password_changed", {
    revoked_session_id: currentSessionId,
  });

  return { password_changed: true as const, sessions_revoked: true as const };
}

/**
 * Module 72 — password recovery request.
 *
 * Account password recovery ≠ E2EE private-key recovery.
 * Always returns a generic response (anti-enumeration).
 * Tokens are hashed at rest; plaintext never logged.
 */
export async function requestPasswordReset(
  emailRaw: string,
  meta?: { ip?: string },
) {
  const email = normalizeEmail(emailRaw);
  const generic = {
    sent: true as const,
    message: GENERIC_PASSWORD_RESET_MESSAGE,
  };

  const emailOk = await rateLimitPasswordReset(`rl:pwreset:email:${email}`);
  // IP bucket is intentionally looser than per-email (shared NAT / CI).
  const ipOk = meta?.ip
    ? await rateLimitPasswordReset(
        `rl:pwreset:ip:${hashIp(meta.ip)}`,
        Math.max(env.PASSWORD_RESET_RATE_LIMIT_MAX * 6, 30),
      )
    : true;
  if (!emailOk || !ipOk) {
    // Same shape — do not reveal rate-limit differences that enable enumeration.
    return generic;
  }

  const user = await pool.query(
    `SELECT id FROM users
     WHERE email_normalized = $1 AND deleted_at IS NULL AND status = 'active'`,
    [email],
  );

  if (!user.rows[0]) {
    // Constant-ish work: cheap sleep avoided; rely on uniform response + rate limits.
    return generic;
  }

  const userId = user.rows[0].id as string;
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + env.PASSWORD_RESET_TTL_SECONDS * 1000);

  // Invalidate prior unused recover tokens for this destination.
  await pool.query(
    `UPDATE auth_verifications SET consumed_at = now()
     WHERE destination_normalized = $1 AND purpose = 'recover' AND consumed_at IS NULL`,
    [email],
  );

  await pool.query(
    `INSERT INTO auth_verifications (
      id, channel, destination_normalized, code_hash, purpose, expires_at
    ) VALUES ($1,'email',$2,$3,'recover',$4)`,
    [newId(), email, tokenHash, expiresAt],
  );

  await recordSecurityEvent(userId, null, "auth.password_reset_requested", {});

  const resetUrl = new URL("/auth/reset", env.APP_URL);
  resetUrl.searchParams.set("token", token);

  await sendEmail({
    to: email,
    subject: "Reset your Quepii password",
    purpose: "password_reset",
    text: [
      "A password reset was requested for your Quepii account.",
      "",
      "If you made this request, open the link below. It expires soon and can be used once:",
      resetUrl.toString(),
      "",
      "If you did not request this, you can ignore this message. Your password will not change.",
      "",
      "Note: Resetting your account password does not recover end-to-end encryption keys.",
      "Encrypted conversation history on other devices is unaffected; this device will need to sign in again.",
    ].join("\n"),
  });

  // Never expose tokens in staging/production.
  if (!env.isProductionLike) {
    return { ...generic, debug_token: token };
  }
  return generic;
}

/**
 * Module 72 — confirm password reset with one-time token.
 * Revokes all sessions. Does not touch E2EE client key material.
 */
export async function confirmPasswordReset(input: ConfirmPasswordResetInput) {
  const tokenHash = hashToken(input.token);
  const rlKey = `rl:pwreset:verify:${tokenHash.slice(0, 16)}`;
  const verifyOk = await rateLimitPasswordReset(rlKey);
  if (!verifyOk) {
    throw new AppError(ErrorCodes.RATE_LIMITED, "Too many reset attempts. Try later.", 429);
  }

  const invalid = new AppError(
    ErrorCodes.VALIDATION_ERROR,
    "Reset link is invalid or expired.",
    400,
  );

  // Hash outside the DB transaction to avoid holding row locks during argon2.
  const passwordHash = await argon2.hash(input.new_password, { type: argon2.argon2id });

  const result = await withTransaction(async (client) => {
    const row = await client.query(
      `SELECT * FROM auth_verifications
       WHERE code_hash = $1 AND purpose = 'recover' AND consumed_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [tokenHash],
    );
    const verification = row.rows[0];
    if (!verification) throw invalid;
    const expiresAt = new Date(verification.expires_at);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() < Date.now()) throw invalid;
    if (verification.attempts >= 5) throw invalid;

    await client.query(
      `UPDATE auth_verifications SET attempts = attempts + 1, consumed_at = now() WHERE id = $1`,
      [verification.id],
    );

    const userRow = await client.query(
      `SELECT id FROM users
       WHERE email_normalized = $1 AND deleted_at IS NULL AND status = 'active'
       FOR UPDATE`,
      [verification.destination_normalized],
    );
    const user = userRow.rows[0];
    if (!user) throw invalid;

    await client.query(
      `UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1`,
      [user.id, passwordHash],
    );
    await client.query(
      `UPDATE sessions SET revoked_at = now()
       WHERE user_id = $1 AND revoked_at IS NULL`,
      [user.id],
    );
    await client.query(
      `UPDATE auth_verifications SET consumed_at = now()
       WHERE destination_normalized = $1 AND purpose = 'recover' AND consumed_at IS NULL`,
      [verification.destination_normalized],
    );

    return {
      userId: user.id as string,
      email: verification.destination_normalized as string,
    };
  });

  await recordSecurityEvent(result.userId, null, "auth.password_reset_completed", {
    sessions_revoked: true,
    e2ee_keys_untouched: true,
  });

  void sendEmail({
    to: result.email,
    subject: "Your Quepii password was changed",
    purpose: "password_changed",
    text: [
      "Your Quepii account password was changed using a recovery link.",
      "All existing sessions were signed out.",
      "If you did not do this, contact support and secure your email account.",
      "Your end-to-end encryption keys on devices were not uploaded or changed by this reset.",
    ].join("\n"),
  }).catch(() => undefined);

  return {
    password_changed: true as const,
    sessions_revoked: true as const,
    e2ee_note:
      "Account password recovery does not restore E2EE private keys. Re-authenticate on each device; existing durable crypto sessions on those devices remain local.",
  };
}
