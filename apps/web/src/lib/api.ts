import { QuepiiClient } from "@quepii/api-client";
import {
  accessTokenExpiresAt,
  clearSession,
  getAccessToken,
  getRefreshToken,
  setSession,
} from "./session";

let refreshing: Promise<boolean> | null = null;

async function refreshOnce(): Promise<boolean> {
  const exp = accessTokenExpiresAt(getAccessToken());
  const legacy = getRefreshToken();
  if (!legacy && exp && exp - Date.now() > 90_000) return true;
  const bare = new QuepiiClient({
    baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001",
    credentials: "include",
  });
  try {
    const tokens = await bare.refresh();
    setSession(tokens.access_token);
    return true;
  } catch {
    const legacy = getRefreshToken();
    if (!legacy) return false;
    try {
      const tokens = await bare.refresh(legacy);
      setSession(tokens.access_token);
      return true;
    } catch {
      return false;
    }
  }
}

export async function refreshWebSession(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.locks) {
        return await navigator.locks.request("quepii-refresh", refreshOnce);
      }
      return await refreshOnce();
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function handleUnauthorized() {
  clearSession();
  if (typeof window !== "undefined" && !window.location.pathname.startsWith("/auth")) {
    sessionStorage.setItem("quepii_session_ended", "SESSION_REVOKED");
    window.location.href = "/auth?ended=1";
  }
}

export const api = new QuepiiClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001",
  credentials: "include",
  getAccessToken: () => getAccessToken(),
  refreshAccessToken: () => refreshWebSession(),
  onUnauthorized: () => {
    void handleUnauthorized();
  },
});

export function bareApi() {
  return new QuepiiClient({
    baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001",
    credentials: "include",
  });
}
