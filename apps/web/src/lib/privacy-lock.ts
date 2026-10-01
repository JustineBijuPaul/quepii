/**
 * Web app-lock state (Module 20).
 * Biometric verification uses WebAuthn when available; otherwise a local device PIN gate.
 * Never stores biometric templates. Unlock does not create a new device identity.
 */

export type LockState = "UNLOCKED" | "LOCK_REQUIRED" | "AUTHENTICATING" | "LOCKED" | "AUTH_FAILED";

const LOCK_KEY = "quepii_app_lock_v1";
const PIN_KEY = "quepii_app_lock_pin_hash_v1";

export interface AppLockConfig {
  enabled: boolean;
  autoLockTimeoutSeconds: number;
  lockOnBackground: boolean;
  lastUnlockAt: number;
}

function defaultConfig(): AppLockConfig {
  return {
    enabled: false,
    autoLockTimeoutSeconds: 60,
    lockOnBackground: true,
    lastUnlockAt: Date.now(),
  };
}

export function loadLockConfig(): AppLockConfig {
  if (typeof window === "undefined") return defaultConfig();
  try {
    const raw = sessionStorage.getItem(LOCK_KEY);
    if (!raw) return defaultConfig();
    return { ...defaultConfig(), ...JSON.parse(raw) };
  } catch {
    return defaultConfig();
  }
}

export function saveLockConfig(cfg: AppLockConfig) {
  sessionStorage.setItem(LOCK_KEY, JSON.stringify(cfg));
}

export function markUnlocked() {
  const cfg = loadLockConfig();
  cfg.lastUnlockAt = performance.now() ? Date.now() : Date.now();
  saveLockConfig(cfg);
}

export function shouldRequireLock(cfg: AppLockConfig = loadLockConfig()): boolean {
  if (!cfg.enabled) return false;
  if (cfg.autoLockTimeoutSeconds === 0) return true;
  const elapsed = Date.now() - cfg.lastUnlockAt;
  return elapsed >= cfg.autoLockTimeoutSeconds * 1000;
}

async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function setLocalUnlockPin(pin: string) {
  if (pin.length < 4 || pin.length > 32) throw new Error("PIN must be 4–32 characters");
  sessionStorage.setItem(PIN_KEY, await sha256Hex(`quepii:${pin}`));
}

export async function verifyLocalUnlockPin(pin: string): Promise<boolean> {
  const expected = sessionStorage.getItem(PIN_KEY);
  if (!expected) return false;
  return (await sha256Hex(`quepii:${pin}`)) === expected;
}

export function hasLocalUnlockPin(): boolean {
  return Boolean(typeof window !== "undefined" && sessionStorage.getItem(PIN_KEY));
}

/**
 * Attempt platform authenticator (WebAuthn). Falls back to false if unavailable.
 * Does not send biometric data to the backend.
 */
export async function tryWebAuthnUnlock(): Promise<boolean> {
  if (typeof window === "undefined" || !window.PublicKeyCredential) return false;
  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const cred = (await navigator.credentials.get({
      publicKey: {
        challenge,
        timeout: 60_000,
        userVerification: "required",
        rpId: window.location.hostname,
      },
    })) as PublicKeyCredential | null;
    return Boolean(cred);
  } catch {
    return false;
  }
}
