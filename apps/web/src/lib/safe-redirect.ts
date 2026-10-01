/**
 * Safe internal redirect helper — blocks open redirects (Module 21).
 * Only same-origin relative paths starting with `/` (not `//`) are allowed.
 */
export function safeInternalPath(candidate: string | null): string | null {
  if (!candidate) return null;
  if (!candidate.startsWith("/")) return null;
  if (candidate.startsWith("//")) return null;
  if (candidate.includes("://")) return null;
  if (candidate.includes("\\")) return null;
  return candidate;
}
