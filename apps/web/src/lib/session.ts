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
  // App-lock PIN hash / lock config are session-scoped privacy UX — clear on logout.
  sessionStorage.removeItem("quepii_app_lock_v1");
  sessionStorage.removeItem("quepii_app_lock_pin_hash_v1");
}

/** Full local logout cleanup: tokens + crypto/sessions IDB + offline outbox + sync cursors. */
export async function clearLocalClientState() {
  clearSession();
  const { wipeDeviceKeys } = await import("./keystore");
  const { clearOutbox } = await import("./offline-queue");
  const { clearSyncState } = await import("./sync-state");
  await wipeDeviceKeys().catch(() => undefined);
  await clearOutbox().catch(() => undefined);
  await clearSyncState().catch(() => undefined);
}
