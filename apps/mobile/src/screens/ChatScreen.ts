/**
 * Mobile chat screen contract.
 * Native modules required for production: biometrics, secure storage,
 * WebRTC, push, background privacy, call UI.
 *
 * Modules 43–47: encrypted outbox + SecureSessionStore wiring points.
 */
import { clearOutboxMobile, flushOutboxMobile, listOutboxMobile } from "../lib/offline-outbox";
import { SecureSessionStore } from "../lib/session-store";
import { createSecureStore, REFRESH_TOKEN_STORAGE_KEY, ACCESS_TOKEN_STORAGE_KEY } from "../lib/secure-storage";

export const ChatScreenRequirements = {
  encryptBeforeSend: true,
  offlineQueueEncrypted: true,
  noPlaintextFallback: true,
  privacyOverlayOnBackground: true,
  durableSessionStore: true,
  outboxFlushOnForeground: true,
  failureStateUx: true,
} as const;

/** Call on AppState active / NetInfo reconnect (single-flight inside flush). */
export async function onMobileLifecycleResume(
  send: Parameters<typeof flushOutboxMobile>[0],
): Promise<{ sent: number; failed: number; pending: number }> {
  const result = await flushOutboxMobile(send);
  const pending = (await listOutboxMobile()).length;
  return { ...result, pending };
}

/** Logout / account switch — wipe secrets + outbox + sessions. */
export async function clearMobileLocalState(testMode = false): Promise<void> {
  const store = createSecureStore(testMode);
  await store.deleteItem(ACCESS_TOKEN_STORAGE_KEY);
  await store.deleteItem(REFRESH_TOKEN_STORAGE_KEY);
  await clearOutboxMobile(testMode);
  const sessions = new SecureSessionStore(testMode);
  await sessions.wipeAll();
}
