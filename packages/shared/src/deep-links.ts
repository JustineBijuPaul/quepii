/**
 * Deep link allowlist shared by mobile/web (Module 22).
 */

const ALLOWED_HTTPS_HOSTS = new Set(["quepii.app", "www.quepii.app", "localhost"]);
const ALLOWED_PATH_PREFIXES = ["/connect", "/invite", "/auth/reset", "/auth/forgot"];

export type SafeDeepLink =
  | { ok: true; kind: "connect"; token?: string }
  | { ok: true; kind: "password_reset"; token?: string }
  | { ok: true; kind: "password_forgot" }
  | { ok: false; reason: string };

export function parseSafeDeepLink(url: string): SafeDeepLink {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, reason: "malformed" };
  }

  if (parsed.protocol === "quepii:") {
    const path = parsed.hostname || parsed.pathname.replace(/^\//, "");
    if (path === "connect" || parsed.pathname.startsWith("/connect")) {
      const token = parsed.searchParams.get("token") ?? undefined;
      if (token && (token.length > 256 || /[^\w.-]/.test(token))) {
        return { ok: false, reason: "invalid_token" };
      }
      return { ok: true, kind: "connect", token };
    }
    if (path === "reset" || parsed.pathname.startsWith("/auth/reset") || path === "auth") {
      if (parsed.pathname.includes("reset") || path === "reset") {
        const token = parsed.searchParams.get("token") ?? undefined;
        if (token && (token.length > 256 || /[^\w.-]/.test(token))) {
          return { ok: false, reason: "invalid_token" };
        }
        return { ok: true, kind: "password_reset", token };
      }
      if (parsed.pathname.includes("forgot")) {
        return { ok: true, kind: "password_forgot" };
      }
    }
    return { ok: false, reason: "unsupported_path" };
  }

  if (parsed.protocol === "https:" || parsed.protocol === "http:") {
    if (parsed.protocol === "https:" || parsed.hostname === "localhost") {
      if (parsed.protocol === "https:" && !ALLOWED_HTTPS_HOSTS.has(parsed.hostname.toLowerCase())) {
        return { ok: false, reason: "untrusted_host" };
      }
      if (parsed.protocol === "http:" && parsed.hostname !== "localhost") {
        return { ok: false, reason: "untrusted_host" };
      }
    } else {
      return { ok: false, reason: "untrusted_host" };
    }
    if (!ALLOWED_PATH_PREFIXES.some((p) => parsed.pathname.startsWith(p))) {
      return { ok: false, reason: "unsupported_path" };
    }
    const token = parsed.searchParams.get("token") ?? undefined;
    if (token && (token.length > 256 || /[^\w.-]/.test(token))) {
      return { ok: false, reason: "invalid_token" };
    }
    if (parsed.pathname.startsWith("/auth/reset")) {
      return { ok: true, kind: "password_reset", token };
    }
    if (parsed.pathname.startsWith("/auth/forgot")) {
      return { ok: true, kind: "password_forgot" };
    }
    return { ok: true, kind: "connect", token };
  }

  return { ok: false, reason: "unsupported_scheme" };
}
