import { SignJWT, jwtVerify } from "jose";
import { env } from "../../config/env.js";
import type { AdminRole } from "./rbac.js";

const ADMIN_AUDIENCE = "quepii-admin";

export interface AdminAccessClaims {
  sub: string;
  role: AdminRole;
  session_id: string;
  typ: "admin";
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

const secret = () => new TextEncoder().encode(env.JWT_ACCESS_SECRET);

export async function signAdminAccessToken(input: {
  adminId: string;
  role: AdminRole;
  sessionId: string;
  ttlSeconds?: number;
}): Promise<{ accessToken: string; expiresIn: number }> {
  const expiresIn = input.ttlSeconds ?? Math.min(env.ACCESS_TOKEN_TTL_SECONDS, 900);
  const accessToken = await new SignJWT({
    role: input.role,
    session_id: input.sessionId,
    typ: "admin",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(input.adminId)
    .setIssuer(env.JWT_ISSUER)
    .setAudience(ADMIN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${expiresIn}s`)
    .sign(secret());
  return { accessToken, expiresIn };
}

export async function verifyAdminAccessToken(token: string): Promise<AdminAccessClaims> {
  const { payload } = await jwtVerify(token, secret(), {
    issuer: env.JWT_ISSUER,
    audience: ADMIN_AUDIENCE,
  });
  if (
    typeof payload.sub !== "string" ||
    typeof payload.session_id !== "string" ||
    payload.typ !== "admin" ||
    typeof payload.role !== "string"
  ) {
    throw new Error("Invalid admin token");
  }
  return {
    sub: payload.sub,
    role: payload.role as AdminRole,
    session_id: payload.session_id,
    typ: "admin",
    iss: String(payload.iss),
    aud: String(payload.aud),
    iat: Number(payload.iat),
    exp: Number(payload.exp),
  };
}
