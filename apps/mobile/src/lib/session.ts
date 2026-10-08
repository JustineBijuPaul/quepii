/**
 * Module 48 — Auth session tokens in SecureStore + in-memory access for API.
 */

import {
  ACCESS_TOKEN_STORAGE_KEY,
  REFRESH_TOKEN_STORAGE_KEY,
  createSecureStore,
} from "./secure-storage";
import { SecureSessionStore } from "./session-store";
import { clearOutboxMobile } from "./offline-outbox";
import { wipePlaintextCache } from "./plaintext-cache";

const DEVICE_ID_KEY = "quepii.device.id";
const IDENTITY_PRIV_KEY = "quepii.identity.private";
const SPK_PRIV_KEY = "quepii.spk.private";
const OTP_PRIV_KEY = "quepii.otp.private";
const DEVICE_PUBLIC_KEY = "quepii.device.public_bundle";
const PENDING_INVITE_KEY = "quepii.pending.invite_token";
const PROFILE_DONE_KEY = "quepii.onboarding.profile_done";

let memoryAccess: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function onUnauthorized(handler: () => void) {
  unauthorizedHandler = handler;
}

export function notifyUnauthorized() {
  unauthorizedHandler?.();
}

export async function getAccessToken(): Promise<string | null> {
  if (memoryAccess) return memoryAccess;
  const store = createSecureStore();
  memoryAccess = await store.getItem(ACCESS_TOKEN_STORAGE_KEY);
  return memoryAccess;
}

export async function getRefreshToken(): Promise<string | null> {
  const store = createSecureStore();
  return store.getItem(REFRESH_TOKEN_STORAGE_KEY);
}

export async function setSession(access: string, refresh?: string | null): Promise<void> {
  const store = createSecureStore();
  memoryAccess = access;
  await store.setItem(ACCESS_TOKEN_STORAGE_KEY, access);
  if (refresh) await store.setItem(REFRESH_TOKEN_STORAGE_KEY, refresh);
}

export async function clearAuthTokens(): Promise<void> {
  const store = createSecureStore();
  memoryAccess = null;
  await store.deleteItem(ACCESS_TOKEN_STORAGE_KEY);
  await store.deleteItem(REFRESH_TOKEN_STORAGE_KEY);
}

export async function setDeviceId(id: string): Promise<void> {
  await createSecureStore().setItem(DEVICE_ID_KEY, id);
}

export async function getDeviceId(): Promise<string | null> {
  return createSecureStore().getItem(DEVICE_ID_KEY);
}

export async function setPendingInviteToken(token: string | null): Promise<void> {
  const store = createSecureStore();
  if (!token) await store.deleteItem(PENDING_INVITE_KEY);
  else await store.setItem(PENDING_INVITE_KEY, token);
}

export async function getPendingInviteToken(): Promise<string | null> {
  return createSecureStore().getItem(PENDING_INVITE_KEY);
}

export async function setProfileOnboardingDone(done: boolean): Promise<void> {
  const store = createSecureStore();
  if (done) await store.setItem(PROFILE_DONE_KEY, "1");
  else await store.deleteItem(PROFILE_DONE_KEY);
}

export async function isProfileOnboardingDone(): Promise<boolean> {
  return (await createSecureStore().getItem(PROFILE_DONE_KEY)) === "1";
}

export {
  DEVICE_ID_KEY,
  IDENTITY_PRIV_KEY,
  SPK_PRIV_KEY,
  OTP_PRIV_KEY,
  DEVICE_PUBLIC_KEY,
};

/**
 * Logout / account switch — keep outbox only if explicitly needed; default wipe
 * account-scoped secrets. Queued ciphertext is account-bound so clear on logout.
 */
export async function clearLocalClientState(): Promise<void> {
  // Lazy import avoids session ↔ api ↔ notifications cycle at module load.
  await import("./notifications")
    .then((m) => m.revokePushOnLogout())
    .catch(() => undefined);
  const store = createSecureStore();
  memoryAccess = null;
  const keys = [
    ACCESS_TOKEN_STORAGE_KEY,
    REFRESH_TOKEN_STORAGE_KEY,
    DEVICE_ID_KEY,
    IDENTITY_PRIV_KEY,
    SPK_PRIV_KEY,
    OTP_PRIV_KEY,
    DEVICE_PUBLIC_KEY,
    PENDING_INVITE_KEY,
    PROFILE_DONE_KEY,
  ];
  for (const k of keys) {
    await store.deleteItem(k).catch(() => undefined);
  }
  await clearOutboxMobile().catch(() => undefined);
  await wipePlaintextCache().catch(() => undefined);
  const sessions = new SecureSessionStore();
  await sessions.wipeAll().catch(() => undefined);
}
