const ACCESS = "quepii_access";
const REFRESH = "quepii_refresh";

/**
 * Web session helpers.
 * Long-lived secrets should migrate to HttpOnly cookies / WebAuthn-backed storage.
 * Refresh tokens must never be placed in URLs or logs.
 */
export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(ACCESS);
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(REFRESH);
}

export function setSession(access: string, refresh?: string) {
  sessionStorage.setItem(ACCESS, access);
  if (refresh) sessionStorage.setItem(REFRESH, refresh);
}

export function clearSession() {
  sessionStorage.removeItem(ACCESS);
  sessionStorage.removeItem(REFRESH);
}
