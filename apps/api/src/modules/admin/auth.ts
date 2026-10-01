import type { FastifyReply, FastifyRequest } from "fastify";
import { AppError, ErrorCodes } from "@quepii/shared";
import { pool } from "../../infrastructure/db.js";
import { verifyAdminAccessToken } from "./tokens.js";
import {
  roleHasPermission,
  STEP_UP_PERMISSIONS,
  type AdminPermission,
  type AdminRole,
} from "./rbac.js";

export interface AdminContext {
  adminId: string;
  role: AdminRole;
  sessionId: string;
  stepUpUntil: Date | null;
}

declare module "fastify" {
  interface FastifyRequest {
    admin?: AdminContext;
  }
}

export async function requireAdmin(request: FastifyRequest, _reply: FastifyReply) {
  const header = request.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    throw new AppError(ErrorCodes.UNAUTHORIZED, "Admin authentication required.", 401);
  }
  const token = header.slice("Bearer ".length).trim();
  let claims;
  try {
    claims = await verifyAdminAccessToken(token);
  } catch {
    throw new AppError(ErrorCodes.UNAUTHORIZED, "Invalid or expired admin token.", 401);
  }

  const result = await pool.query(
    `SELECT s.revoked_at, s.expires_at, s.step_up_until, a.status, a.role
     FROM admin_sessions s
     JOIN admin_accounts a ON a.id = s.admin_id
     WHERE s.id = $1 AND s.admin_id = $2`,
    [claims.session_id, claims.sub],
  );
  const row = result.rows[0];
  if (!row || row.revoked_at || row.expires_at < new Date()) {
    throw new AppError(ErrorCodes.SESSION_REVOKED, "Admin session is no longer valid.", 401);
  }
  if (row.status !== "active") {
    throw new AppError(ErrorCodes.ADMIN_FORBIDDEN, "Admin account is disabled.", 403);
  }
  if (row.role !== claims.role) {
    throw new AppError(ErrorCodes.ADMIN_FORBIDDEN, "Admin role mismatch.", 403);
  }

  request.admin = {
    adminId: claims.sub,
    role: claims.role as AdminRole,
    sessionId: claims.session_id,
    stepUpUntil: row.step_up_until,
  };
}

export function requirePermission(permission: AdminPermission) {
  return async (request: FastifyRequest, _reply: FastifyReply) => {
    if (!request.admin) {
      throw new AppError(ErrorCodes.UNAUTHORIZED, "Admin authentication required.", 401);
    }
    if (!roleHasPermission(request.admin.role, permission)) {
      throw new AppError(ErrorCodes.ADMIN_FORBIDDEN, "Insufficient admin privileges.", 403);
    }
    if (STEP_UP_PERMISSIONS.has(permission)) {
      const until = request.admin.stepUpUntil;
      if (!until || until < new Date()) {
        throw new AppError(
          ErrorCodes.ADMIN_STEP_UP_REQUIRED,
          "Re-authenticate to perform this privileged action.",
          403,
        );
      }
    }
  };
}
