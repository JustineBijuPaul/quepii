"use client";

import { useEffect } from "react";
import { registerNotificationWorker } from "@/lib/browser-notify";

/** Registers the notification worker. Does not ask for permission on load. */
export function BrowserPush() {
  useEffect(() => {
    void registerNotificationWorker();
  }, []);
  return null;
}
