import type { FastifyReply, FastifyRequest } from "fastify";
import { AppError, ErrorCodes } from "@quepii/shared";
import { pool } from "../infrastructure/db.js";
import { verifyAccessToken } from "../modules/auth/tokens.js";

export interface AuthContext {
  userId: string;
  deviceId: string;
  sessionId: string;
}

declare module "fastify" {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}

/**
 * Every protected endpoint verifies authentication + device/session validity.
 * Fail closed: if authorization cannot be verified → DENY.
 */
export async function requireAuth(request: FastifyRequest, _reply: FastifyReply) {
  const header = request.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    throw new AppError(ErrorCodes.UNAUTHORIZED, "Authentication required.", 401);
  }
  const token = header.slice("Bearer ".length).trim();
  let claims;
  try {
    claims = await verifyAccessToken(token);
  } catch {
    throw new AppError(ErrorCodes.UNAUTHORIZED, "Invalid or expired access token.", 401);
  }

  const result = await pool.query(
    `SELECT s.revoked_at, s.expires_at, d.status AS device_status, u.status AS user_status
     FROM sessions s
     JOIN devices d ON d.id = s.device_id
     JOIN users u ON u.id = s.user_id
     WHERE s.id = $1 AND s.user_id = $2 AND s.device_id = $3`,
    [claims.session_id, claims.sub, claims.device_id],
  );
  const row = result.rows[0];
  if (!row || row.revoked_at || row.expires_at < new Date()) {
    throw new AppError(ErrorCodes.SESSION_REVOKED, "Session is no longer valid.", 401);
  }
  if (row.device_status !== "active") {
    throw new AppError(ErrorCodes.DEVICE_REVOKED, "Device has been revoked.", 403);
  }
  if (row.user_status !== "active") {
    throw new AppError(ErrorCodes.FORBIDDEN, "Account is not active.", 403);
  }

  request.auth = {
    userId: claims.sub,
    deviceId: claims.device_id,
    sessionId: claims.session_id,
  };
}
