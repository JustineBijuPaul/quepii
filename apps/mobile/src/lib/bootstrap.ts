/**
 * Module 48 — App startup state machine.
 *
 * BOOTING → RESTORING_SESSION → AUTHENTICATED | UNAUTHENTICATED
 * Authenticated route: profile → connect → chat
 */

import { api, bareApi } from "./api";
import {
  getAccessToken,
  getPendingInviteToken,
  getRefreshToken,
  isProfileOnboardingDone,
  setSession,
  clearAuthTokens,
} from "./session";
import type { BootRoute } from "./routes";
export type { BootRoute } from "./routes";
export { hrefForBoot } from "./routes";

export type BootState =
  | { phase: "BOOTING" }
  | { phase: "RESTORING_SESSION" }
  | { phase: "UNAUTHENTICATED"; route: "auth" }
  | { phase: "AUTHENTICATED"; route: BootRoute };

export async function resolveBootRoute(): Promise<BootState> {
  let access = await getAccessToken();
  if (!access) {
    const refresh = await getRefreshToken();
    if (refresh) {
      try {
        const tokens = await bareApi().refresh(refresh);
        await setSession(tokens.access_token, tokens.refresh_token ?? refresh);
        access = tokens.access_token;
      } catch {
        await clearAuthTokens();
        return { phase: "UNAUTHENTICATED", route: "auth" };
      }
    } else {
      return { phase: "UNAUTHENTICATED", route: "auth" };
    }
  }

  try {
    const me = await api.me();
    const profileDone =
      (await isProfileOnboardingDone()) ||
      Boolean(me.display_name && me.display_name.trim().length > 0);
    if (!profileDone) {
      return { phase: "AUTHENTICATED", route: { name: "profile" } };
    }

    const pending = await getPendingInviteToken();
    const connection = await api.getConnection();
    if ("id" in connection && connection.id) {
      return { phase: "AUTHENTICATED", route: { name: "chat" } };
    }
    return {
      phase: "AUTHENTICATED",
      route: { name: "connect", pendingToken: pending ?? undefined },
    };
  } catch {
    await clearAuthTokens();
    return { phase: "UNAUTHENTICATED", route: "auth" };
  }
}
