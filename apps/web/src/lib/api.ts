import { QuepiiClient } from "@quepii/api-client";
import {
  clearLocalClientState,
  clearSession,
  getAccessToken,
  getRefreshToken,
  setSession,
} from "./session";

let refreshing: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const refresh = getRefreshToken();
      if (!refresh) return false;
      const bare = new QuepiiClient({
        baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001",
      });
      const tokens = await bare.refresh(refresh);
      setSession(tokens.access_token, tokens.refresh_token ?? refresh);
      return true;
    } catch {
      clearSession();
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function handleUnauthorized() {
  await clearLocalClientState().catch(() => undefined);
  if (typeof window !== "undefined" && !window.location.pathname.startsWith("/auth")) {
    sessionStorage.setItem("quepii_session_ended", "SESSION_REVOKED");
    window.location.href = "/auth?ended=1";
  }
}

export const api = new QuepiiClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001",
  getAccessToken: () => getAccessToken(),
  refreshAccessToken: () => tryRefresh(),
  onUnauthorized: () => {
    void handleUnauthorized();
  },
});

export function bareApi() {
  return new QuepiiClient({
    baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001",
  });
}
