/**
 * Module 60 — Web session bootstrap after cold load.
 */

import { api, bareApi } from "./api";
import {
  PENDING_INVITE_KEY,
  safePostAuthPath,
  setAuthState,
  takePendingInvite,
} from "./auth-state";
import { getAccessToken, getRefreshToken, setSession } from "./session";

export type BootRoute = "/auth" | "/connect" | "/chat" | string;

export async function bootstrapWebSession(nextHint?: string | null): Promise<{
  route: BootRoute;
  authenticated: boolean;
}> {
  setAuthState("BOOTING");
  try {
    let token = getAccessToken();
    if (!token) {
      const refresh = getRefreshToken();
      if (!refresh) {
        setAuthState("UNAUTHENTICATED");
        return { route: "/auth", authenticated: false };
      }
      setAuthState("RESTORING_SESSION");
      try {
        const tokens = await bareApi().refresh(refresh);
        setSession(tokens.access_token, tokens.refresh_token ?? refresh);
        token = tokens.access_token;
      } catch {
        setAuthState("SESSION_EXPIRED");
        return { route: "/auth", authenticated: false };
      }
    }

    setAuthState("AUTHENTICATED");
    await api.me();

    const pending = takePendingInvite();
    if (pending) {
      return {
        route: `/connect?token=${encodeURIComponent(pending)}`,
        authenticated: true,
      };
    }

    try {
      const connection = await api.getConnection();
      if ("id" in connection && connection.id) {
        return { route: "/chat", authenticated: true };
      }
    } catch {
      /* fall through to connect */
    }

    return { route: safePostAuthPath(nextHint), authenticated: true };
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "DEVICE_REVOKED" || code === "SESSION_REVOKED") {
      setAuthState("SESSION_REVOKED");
    } else {
      setAuthState("ERROR");
    }
    return { route: "/auth", authenticated: false };
  }
}

export function captureInviteFromLocation(): void {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  const token = params.get("token");
  if (token) sessionStorage.setItem(PENDING_INVITE_KEY, token);
}
