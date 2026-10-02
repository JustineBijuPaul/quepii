import { QuepiiClient } from "@quepii/api-client";
import { API_URL } from "./config";
import {
  clearAuthTokens,
  clearLocalClientState,
  getAccessToken,
  getRefreshToken,
  notifyUnauthorized,
  setSession,
} from "./session";

let refreshing: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const refresh = await getRefreshToken();
      if (!refresh) return false;
      const bare = new QuepiiClient({ baseUrl: API_URL });
      const tokens = await bare.refresh(refresh);
      await setSession(tokens.access_token, tokens.refresh_token ?? refresh);
      return true;
    } catch (err) {
      const code = (err as { code?: string; body?: { error?: { code?: string } } })?.code
        ?? (err as { body?: { error?: { code?: string } } })?.body?.error?.code;
      await clearAuthTokens();
      if (code === "DEVICE_REVOKED" || code === "SESSION_REVOKED") {
        await clearLocalClientState().catch(() => undefined);
      }
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export const api = new QuepiiClient({
  baseUrl: API_URL,
  getAccessToken: () => getAccessToken(),
  refreshAccessToken: () => tryRefresh(),
  onUnauthorized: () => {
    void (async () => {
      await clearLocalClientState().catch(() => undefined);
      notifyUnauthorized();
    })();
  },
});

/** Unauthenticated client for register/login before session exists. */
export function bareApi() {
  return new QuepiiClient({ baseUrl: API_URL });
}
