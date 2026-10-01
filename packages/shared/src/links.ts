/**
 * Social link URL validation + provider detection (Module 16).
 * Prefer client-side preview; server must never fetch arbitrary URLs without SSRF controls.
 */

export type SocialProvider = "instagram" | "threads" | "x" | "twitter" | "generic" | "unsupported";

/** Provider abstraction — UI/platform code should go through this, not ad-hoc host checks. */
export interface SocialLinkProvider {
  id: SocialProvider;
  detect(hostname: string): boolean;
  normalize(url: URL): string;
  renderMetadata(url: URL): { displayTitle: string; displayDomain: string };
}

export const SOCIAL_LINK_PROVIDERS: SocialLinkProvider[] = [
  {
    id: "instagram",
    detect: (h) => ["instagram.com", "www.instagram.com"].includes(h),
    normalize: (url) => url.toString(),
    renderMetadata: (url) => ({ displayTitle: "Instagram", displayDomain: url.hostname.toLowerCase() }),
  },
  {
    id: "threads",
    detect: (h) => ["threads.net", "www.threads.net"].includes(h),
    normalize: (url) => url.toString(),
    renderMetadata: (url) => ({ displayTitle: "Threads", displayDomain: url.hostname.toLowerCase() }),
  },
  {
    id: "x",
    detect: (h) => ["x.com", "www.x.com"].includes(h),
    normalize: (url) => url.toString(),
    renderMetadata: (url) => ({ displayTitle: "X", displayDomain: url.hostname.toLowerCase() }),
  },
  {
    id: "twitter",
    detect: (h) => ["twitter.com", "www.twitter.com", "mobile.twitter.com"].includes(h),
    normalize: (url) => url.toString(),
    renderMetadata: (url) => ({ displayTitle: "X", displayDomain: url.hostname.toLowerCase() }),
  },
];

export interface ParsedSocialLink {
  ok: true;
  targetUrl: string;
  displayDomain: string;
  provider: SocialProvider;
  displayTitle: string;
}

export interface InvalidSocialLink {
  ok: false;
  reason: string;
  code:
    | "INVALID_URL"
    | "UNSUPPORTED_SCHEME"
    | "PRIVATE_HOST"
    | "URL_TOO_LONG"
    | "MALFORMED";
}

const MAX_URL_LENGTH = 2048;
const BLOCKED_SCHEMES = new Set([
  "javascript",
  "data",
  "file",
  "vbscript",
  "blob",
  "intent",
  "about",
]);

const PROVIDER_HOSTS: Array<{ provider: SocialProvider; hosts: string[] }> = [
  { provider: "instagram", hosts: ["instagram.com", "www.instagram.com"] },
  { provider: "threads", hosts: ["threads.net", "www.threads.net"] },
  { provider: "x", hosts: ["x.com", "www.x.com"] },
  { provider: "twitter", hosts: ["twitter.com", "www.twitter.com", "mobile.twitter.com"] },
];

function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/\.$/, "");
}

/** Detect dotted-decimal / common private & reserved IPv4 forms. */
export function isPrivateOrReservedIpv4(host: string): boolean {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const parts = m.slice(1).map(Number);
  if (parts.some((n) => n > 255)) return true;
  const [a, b] = parts as [number, number, number, number];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast/reserved
  return false;
}

export function isBlockedHostname(host: string): boolean {
  const h = normalizeHost(host);
  if (!h) return true;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local")) return true;
  if (h === "metadata.google.internal") return true;
  if (h === "[::1]" || h === "::1") return true;
  if (h.startsWith("[") && h.includes("]")) {
    const inner = h.slice(1, h.indexOf("]")).toLowerCase();
    if (inner === "::1" || inner.startsWith("fc") || inner.startsWith("fd") || inner.startsWith("fe80")) {
      return true;
    }
    // IPv4-mapped IPv6 :ffff:x.x.x.x
    const mapped = inner.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped && isPrivateOrReservedIpv4(mapped[1]!)) return true;
  }
  if (isPrivateOrReservedIpv4(h)) return true;
  return false;
}

export function detectSocialProvider(hostname: string): SocialProvider {
  const h = normalizeHost(hostname);
  for (const provider of SOCIAL_LINK_PROVIDERS) {
    if (provider.detect(h)) return provider.id;
  }
  for (const entry of PROVIDER_HOSTS) {
    if (entry.hosts.includes(h)) return entry.provider;
  }
  return "generic";
}

export function parseSocialLink(input: string): ParsedSocialLink | InvalidSocialLink {
  if (typeof input !== "string" || !input.trim()) {
    return { ok: false, reason: "Empty URL", code: "INVALID_URL" };
  }
  const trimmed = input.trim();
  if (trimmed.length > MAX_URL_LENGTH) {
    return { ok: false, reason: "URL too long", code: "URL_TOO_LONG" };
  }

  // Reject obvious XSS / scheme tricks before URL parse
  const lower = trimmed.toLowerCase();
  for (const scheme of BLOCKED_SCHEMES) {
    if (lower.startsWith(`${scheme}:`)) {
      return { ok: false, reason: `Scheme ${scheme} is not allowed`, code: "UNSUPPORTED_SCHEME" };
    }
  }

  let url: URL;
  try {
    url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
  } catch {
    return { ok: false, reason: "Malformed URL", code: "MALFORMED" };
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, reason: "Only http(s) URLs are allowed", code: "UNSUPPORTED_SCHEME" };
  }

  // Prefer https for display target when user omitted scheme and we upgraded
  if (!trimmed.includes("://")) {
    url.protocol = "https:";
  }

  if (isBlockedHostname(url.hostname)) {
    return { ok: false, reason: "Private or reserved hosts are not allowed", code: "PRIVATE_HOST" };
  }

  // Reject credentials in URL
  if (url.username || url.password) {
    return { ok: false, reason: "URLs with credentials are not allowed", code: "INVALID_URL" };
  }

  const provider = detectSocialProvider(url.hostname);
  const displayDomain = normalizeHost(url.hostname);
  const displayTitle =
    provider === "instagram"
      ? "Instagram"
      : provider === "threads"
        ? "Threads"
        : provider === "x" || provider === "twitter"
          ? "X"
          : displayDomain;

  return {
    ok: true,
    targetUrl: url.toString(),
    displayDomain,
    provider,
    displayTitle,
  };
}

/** Safe metadata for UI — never includes remote HTML. */
export function toSafeLinkCard(parsed: ParsedSocialLink) {
  return {
    provider: parsed.provider,
    displayDomain: parsed.displayDomain,
    displayTitle: parsed.displayTitle,
    targetUrl: parsed.targetUrl,
  };
}
