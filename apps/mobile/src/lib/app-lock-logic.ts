/**
 * Pure app-lock helpers (no React Native / Expo imports).
 */

export type LockConfigSlice = {
  enabled: boolean;
  lockOnBackground: boolean;
  autoLockTimeoutSeconds: number;
  lastUnlockAt: number;
};

/** Whether backgrounding should engage the lock gate. */
export function shouldLockOnBackground(
  cfg: Pick<LockConfigSlice, "enabled" | "lockOnBackground">,
): boolean {
  return Boolean(cfg.enabled && cfg.lockOnBackground);
}

/** Whether inactivity timeout elapsed since last unlock. */
export function isInactivityExpired(
  cfg: Pick<LockConfigSlice, "enabled" | "autoLockTimeoutSeconds" | "lastUnlockAt">,
  now = Date.now(),
): boolean {
  if (!cfg.enabled) return false;
  const timeoutMs = Math.max(0, cfg.autoLockTimeoutSeconds) * 1000;
  return now - cfg.lastUnlockAt >= timeoutMs;
}
