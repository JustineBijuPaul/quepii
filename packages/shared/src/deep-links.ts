/**
 * Deep link allowlist shared by mobile/web (Module 22).
 */

const ALLOWED_HTTPS_HOSTS = new Set(["quepii.app", "www.quepii.app"]);
const ALLOWED_PATH_PREFIXES = ["/connect", "/invite"];

export type SafeDeepLink =
  | { ok: true; kind: "connect"; token?: string }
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
    return { ok: false, reason: "unsupported_path" };
  }

  if (parsed.protocol === "https:") {
    if (!ALLOWED_HTTPS_HOSTS.has(parsed.hostname.toLowerCase())) {
      return { ok: false, reason: "untrusted_host" };
    }
    if (!ALLOWED_PATH_PREFIXES.some((p) => parsed.pathname.startsWith(p))) {
      return { ok: false, reason: "unsupported_path" };
    }
    const token = parsed.searchParams.get("token") ?? undefined;
    if (token && (token.length > 256 || /[^\w.-]/.test(token))) {
      return { ok: false, reason: "invalid_token" };
    }
    return { ok: true, kind: "connect", token };
  }

  return { ok: false, reason: "unsupported_scheme" };
}
