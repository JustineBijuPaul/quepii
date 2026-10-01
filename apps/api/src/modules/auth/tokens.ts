import { SignJWT, jwtVerify } from "jose";
import { env } from "../../config/env.js";

export interface AccessTokenClaims {
  sub: string;
  device_id: string;
  session_id: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

const secret = () => new TextEncoder().encode(env.JWT_ACCESS_SECRET);

export async function signAccessToken(input: {
  userId: string;
  deviceId: string;
  sessionId: string;
}): Promise<{ accessToken: string; expiresIn: number }> {
  const expiresIn = env.ACCESS_TOKEN_TTL_SECONDS;
  const accessToken = await new SignJWT({
    device_id: input.deviceId,
    session_id: input.sessionId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(input.userId)
    .setIssuer(env.JWT_ISSUER)
    .setAudience(env.JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${expiresIn}s`)
    .sign(secret());

  return { accessToken, expiresIn };
}

export async function verifyAccessToken(token: string): Promise<AccessTokenClaims> {
  const { payload } = await jwtVerify(token, secret(), {
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });

  if (
    typeof payload.sub !== "string" ||
    typeof payload.device_id !== "string" ||
    typeof payload.session_id !== "string"
  ) {
    throw new Error("Invalid token claims");
  }

  return {
    sub: payload.sub,
    device_id: payload.device_id,
    session_id: payload.session_id,
    iss: String(payload.iss),
    aud: String(payload.aud),
    iat: Number(payload.iat),
    exp: Number(payload.exp),
  };
}
