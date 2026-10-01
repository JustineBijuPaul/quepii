import { createHash, randomBytes } from "node:crypto";

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function hashIp(ip: string | undefined): string | null {
  if (!ip) return null;
  return createHash("sha256").update(ip).digest("hex");
}

export function hashUserAgent(ua: string | undefined): string | null {
  if (!ua) return null;
  return createHash("sha256").update(ua).digest("hex");
}

export function generateRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}

export function decodeKeyMaterial(encoded: string): Buffer {
  return Buffer.from(encoded, "base64url");
}
