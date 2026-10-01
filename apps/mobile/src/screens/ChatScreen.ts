/**
 * Mobile chat screen contract.
 * Native modules required for production: biometrics, secure storage,
 * WebRTC, push, background privacy, call UI.
 */
export const ChatScreenRequirements = {
  encryptBeforeSend: true,
  offlineQueueEncrypted: true,
  noPlaintextFallback: true,
  privacyOverlayOnBackground: true,
} as const;
