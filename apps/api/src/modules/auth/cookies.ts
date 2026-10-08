import type { FastifyReply, FastifyRequest } from "fastify";

export const REFRESH_COOKIE = "quepii_refresh";

export function readRefreshCookie(request: FastifyRequest): string | null {
  const raw = request.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === REFRESH_COOKIE) {
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function setRefreshCookie(
  reply: FastifyReply,
  request: FastifyRequest,
  token: string | null,
  maxAgeSeconds: number,
) {
  const secure =
    request.protocol === "https" ||
    request.headers["x-forwarded-proto"] === "https";
  const value = token ? encodeURIComponent(token) : "";
  const parts = [
    `${REFRESH_COOKIE}=${value}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    `Max-Age=${token ? maxAgeSeconds : 0}`,
  ];
  if (secure) parts.push("Secure");
  reply.header("Set-Cookie", parts.join("; "));
}
