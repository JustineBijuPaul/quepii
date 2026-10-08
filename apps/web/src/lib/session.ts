const ACCESS = "quepii_access";
const REFRESH = "quepii_refresh";

/**
 * Access tokens stay in tab sessionStorage (short-lived).
 * The refresh credential is an HttpOnly cookie set by the API, so it survives
 * closing the browser and is shared by every tab. It is not readable by script.
 */

let channel: BroadcastChannel | null = null;

function authChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  if (!channel) {
    channel = new BroadcastChannel("quepii-auth");
    channel.onmessage = (ev: MessageEvent<{ type?: string; access?: string }>) => {
      const data = ev.data;
      if (!data || typeof data !== "object") return;
      if (data.type === "logout") {
        clearSession();
        if (!window.location.pathname.startsWith("/auth")) {
          window.location.href = "/auth?ended=1";
        }
      } else if (data.type === "tokens" && data.access) {
        sessionStorage.setItem(ACCESS, data.access);
        window.dispatchEvent(new Event("quepii-auth-refreshed"));
      }
    };
  }
  return channel;
}

export function ensureAuthChannel() {
  authChannel();
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(ACCESS);
}

/** Legacy tab copy. New sessions keep the refresh token only in the HttpOnly cookie. */
export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(REFRESH);
}

export function accessTokenExpiresAt(token: string | null): number | null {
  if (!token) return null;
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const json = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: number };
    return typeof json.exp === "number" ? json.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function setSession(access: string, _refresh?: string) {
  sessionStorage.setItem(ACCESS, access);
  sessionStorage.removeItem(REFRESH);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("quepii-auth-refreshed"));
    authChannel()?.postMessage({ type: "tokens", access });
  }
}

export function clearSession() {
  sessionStorage.removeItem(ACCESS);
  sessionStorage.removeItem(REFRESH);
  sessionStorage.removeItem("quepii_app_lock_v1");
  sessionStorage.removeItem("quepii_app_lock_pin_hash_v1");
}

/** Sign-out for this tab and any other open Quepii tabs. Does not delete device keys. */
export function notifyLogout() {
  clearSession();
  authChannel()?.postMessage({ type: "logout" });
}

/** Device revocation: tokens plus local cryptographic material. */
export async function clearLocalClientState() {
  notifyLogout();
  const { wipeDeviceKeys } = await import("./keystore");
  const { clearOutbox } = await import("./offline-queue");
  const { clearSyncState } = await import("./sync-state");
  await wipeDeviceKeys().catch(() => undefined);
  await clearOutbox().catch(() => undefined);
  await clearSyncState().catch(() => undefined);
}
