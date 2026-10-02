/**
 * Mobile chat screen contract — implemented by `app/chat.tsx` (Modules 50–52).
 */
export { clearLocalClientState as clearMobileLocalState } from "../lib/session";
export { onMobileLifecycleResume } from "./lifecycle";

export const ChatScreenRequirements = {
  encryptBeforeSend: true,
  offlineQueueEncrypted: true,
  noPlaintextFallback: true,
  privacyOverlayOnBackground: true,
  durableSessionStore: true,
  outboxFlushOnForeground: true,
  failureStateUx: true,
  mediaEncryptedUpload: true,
  voiceNotesEncrypted: true,
} as const;
