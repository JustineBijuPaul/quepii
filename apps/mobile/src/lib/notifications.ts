/**
 * Module 55 — Privacy-preserving push registration (FCM/APNs via Expo).
 * Payloads must stay opaque (type/event only) — never message plaintext.
 */

import { Platform } from "react-native";
import { api } from "./api";
import { createSecureStore } from "./secure-storage";
export { privacySafeNotificationCopy, routeForNotificationData } from "./notification-privacy";

const TOKEN_KEY = "quepii.push.token";
const ENABLED_KEY = "quepii.push.enabled_local";

export type PushPermission = "granted" | "denied" | "undetermined";

async function notificationsMod() {
  return import("expo-notifications");
}

export async function getLocalPushEnabled(): Promise<boolean> {
  return (await createSecureStore().getItem(ENABLED_KEY)) !== "0";
}

export async function setLocalPushEnabled(enabled: boolean): Promise<void> {
  await createSecureStore().setItem(ENABLED_KEY, enabled ? "1" : "0");
}

export async function configureNotificationHandler(): Promise<void> {
  const Notifications = await notificationsMod();
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

export async function requestPushPermission(): Promise<PushPermission> {
  const Notifications = await notificationsMod();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return "granted";
  if (current.status === "denied") return "denied";
  const asked = await Notifications.requestPermissionsAsync();
  if (asked.granted) return "granted";
  if (asked.status === "denied") return "denied";
  return "undetermined";
}

/**
 * Register device token with backend after auth.
 * Uses Expo push token when available (bridges to FCM/APNs in Expo pipeline).
 */
export async function registerPushAfterAuth(): Promise<{ ok: boolean; reason?: string }> {
  try {
    if (!(await getLocalPushEnabled())) return { ok: false, reason: "disabled" };
    await configureNotificationHandler();
    const perm = await requestPushPermission();
    if (perm !== "granted") return { ok: false, reason: perm };

    const Notifications = await notificationsMod();
    const tokenRes = await Notifications.getExpoPushTokenAsync();
    const token = tokenRes.data;
    if (!token) return { ok: false, reason: "no_token" };

    const store = createSecureStore();
    const previous = await store.getItem(TOKEN_KEY);
    if (previous === token) {
      // Still re-register after login for account association
    }
    await store.setItem(TOKEN_KEY, token);

    await api.registerPushDevice({
      platform: Platform.OS === "ios" ? "ios" : "android",
      provider: Platform.OS === "ios" ? "apns" : "fcm",
      token,
    });
    return { ok: true };
  } catch {
    return { ok: false, reason: "register_failed" };
  }
}

export async function revokePushOnLogout(): Promise<void> {
  try {
    await api.revokePushDevice().catch(() => undefined);
  } finally {
    await createSecureStore().deleteItem(TOKEN_KEY).catch(() => undefined);
  }
}
