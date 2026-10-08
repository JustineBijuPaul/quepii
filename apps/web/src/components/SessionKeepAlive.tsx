"use client";

import { useEffect } from "react";
import { refreshWebSession } from "@/lib/api";
import { accessTokenExpiresAt, ensureAuthChannel, getAccessToken } from "@/lib/session";

/** Renew the short-lived access token before it expires. One timer, not a poll loop. */
export function SessionKeepAlive() {
  useEffect(() => {
    let timer = 0;
    let stopped = false;

    const arm = () => {
      window.clearTimeout(timer);
      if (stopped) return;
      const exp = accessTokenExpiresAt(getAccessToken());
      if (!exp) return;
      const delay = Math.max(5_000, exp - Date.now() - 60_000);
      timer = window.setTimeout(() => {
        void refreshWebSession().finally(arm);
      }, delay);
    };

    ensureAuthChannel();
    void refreshWebSession().finally(arm);
    window.addEventListener("quepii-auth-refreshed", arm);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.removeEventListener("quepii-auth-refreshed", arm);
    };
  }, []);

  return null;
}
