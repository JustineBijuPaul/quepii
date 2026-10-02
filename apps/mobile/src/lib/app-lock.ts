/**
 * Module 56 — App lock state machine + biometric bridge.
 * Biometrics via OS LocalAuthentication — never store biometric templates.
 */

import {
  hasMobileUnlockPin,
  loadMobileLockConfig,
  saveMobileLockConfig,
  verifyMobileUnlockPin,
  type MobileLockConfig,
} from "../../lib/privacy-lock";
import { api } from "./api";
import { setShieldState } from "./privacy-shield";
export { shouldLockOnBackground, isInactivityExpired } from "./app-lock-logic";

export type LockState =
  | "UNLOCKED"
  | "LOCK_REQUIRED"
  | "AUTHENTICATING"
  | "AUTHENTICATED"
  | "AUTH_FAILED"
  | "AUTH_CANCELLED"
  | "LOCKED_OUT";

let lockState: LockState = "UNLOCKED";
const listeners = new Set<(s: LockState) => void>();

export function getLockState(): LockState {
  return lockState;
}

function setLockState(next: LockState) {
  lockState = next;
  if (next === "LOCK_REQUIRED" || next === "AUTHENTICATING") {
    setShieldState("LOCKED");
  } else if (next === "UNLOCKED" || next === "AUTHENTICATED") {
    setShieldState("NORMAL");
  }
  for (const l of listeners) l(lockState);
}

export function onLockState(listener: (s: LockState) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function requireLockIfConfigured(): Promise<boolean> {
  const cfg = await loadMobileLockConfig();
  if (!cfg.enabled) return false;
  const hasPin = await hasMobileUnlockPin();
  if (!hasPin && !(await biometricAvailable())) {
    return false;
  }
  setLockState("LOCK_REQUIRED");
  return true;
}

export async function tryUnlockWithPin(pin: string): Promise<boolean> {
  setLockState("AUTHENTICATING");
  const ok = await verifyMobileUnlockPin(pin);
  if (!ok) {
    setLockState("AUTH_FAILED");
    return false;
  }
  const cfg = await loadMobileLockConfig();
  cfg.lastUnlockAt = Date.now();
  await saveMobileLockConfig(cfg);
  setLockState("UNLOCKED");
  return true;
}

export async function biometricAvailable(): Promise<boolean> {
  try {
    const LocalAuth = await import("expo-local-authentication");
    const has = await LocalAuth.hasHardwareAsync();
    const enrolled = await LocalAuth.isEnrolledAsync();
    return has && enrolled;
  } catch {
    return false;
  }
}

export async function tryUnlockWithBiometrics(): Promise<boolean> {
  setLockState("AUTHENTICATING");
  try {
    const LocalAuth = await import("expo-local-authentication");
    const result = await LocalAuth.authenticateAsync({
      promptMessage: "Unlock Quepii",
      cancelLabel: "Use PIN",
      disableDeviceFallback: false,
    });
    if (!result.success) {
      setLockState(result.error === "user_cancel" ? "AUTH_CANCELLED" : "AUTH_FAILED");
      return false;
    }
    const cfg = await loadMobileLockConfig();
    cfg.lastUnlockAt = Date.now();
    await saveMobileLockConfig(cfg);
    setLockState("UNLOCKED");
    return true;
  } catch {
    setLockState("AUTH_FAILED");
    return false;
  }
}

export async function syncLockConfigFromServer(): Promise<MobileLockConfig> {
  try {
    const remote = await api.getSecuritySettings();
    const cfg = await loadMobileLockConfig();
    if (typeof remote.app_lock_enabled === "boolean") cfg.enabled = remote.app_lock_enabled;
    if (typeof remote.auto_lock_timeout_seconds === "number") {
      cfg.autoLockTimeoutSeconds = remote.auto_lock_timeout_seconds;
    }
    if (typeof remote.lock_on_background === "boolean") {
      cfg.lockOnBackground = remote.lock_on_background;
    }
    await saveMobileLockConfig(cfg);
    return cfg;
  } catch {
    return loadMobileLockConfig();
  }
}

export async function persistLockSettings(partial: {
  enabled?: boolean;
  lockOnBackground?: boolean;
  autoLockTimeoutSeconds?: number;
  biometricPreferred?: boolean;
}): Promise<void> {
  const cfg = await loadMobileLockConfig();
  if (partial.enabled != null) cfg.enabled = partial.enabled;
  if (partial.lockOnBackground != null) cfg.lockOnBackground = partial.lockOnBackground;
  if (partial.autoLockTimeoutSeconds != null) {
    cfg.autoLockTimeoutSeconds = partial.autoLockTimeoutSeconds;
  }
  await saveMobileLockConfig(cfg);
  try {
    await api.patchSecuritySettings({
      app_lock_enabled: cfg.enabled,
      auto_lock_timeout_seconds: cfg.autoLockTimeoutSeconds,
      lock_on_background: cfg.lockOnBackground,
      biometric_unlock_enabled: partial.biometricPreferred ?? true,
    });
  } catch {
    /* local config still saved */
  }
}

/** Android FLAG_SECURE / iOS screen capture prevention for sensitive screens. */
export async function setScreenshotProtection(enabled: boolean): Promise<void> {
  try {
    // Dynamic import keeps the native module from loading until needed.
    // On some OEM builds, ScreenCaptureCallback can crash the process if the
    // Expo module registry is not ready — never let that take down the UI.
    const ScreenCapture = await import("expo-screen-capture");
    if (enabled) await ScreenCapture.preventScreenCaptureAsync();
    else await ScreenCapture.allowScreenCaptureAsync();
  } catch {
    /* platform / native module may not support */
  }
}
