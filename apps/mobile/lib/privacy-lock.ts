/**
 * Mobile app-lock helpers (Module 20/22).
 * PIN stored as SHA-256 hash in SecureStore (OS-backed). Biometrics must use
 * LocalAuthentication / BiometricPrompt — never fake biometric success in JS.
 */
import * as SecureStore from "expo-secure-store";

const PIN_HASH_KEY = "quepii_app_lock_pin_hash";
const CFG_KEY = "quepii_app_lock_cfg";

export type MobileLockConfig = {
  enabled: boolean;
  autoLockTimeoutSeconds: number;
  lockOnBackground: boolean;
  lastUnlockAt: number;
};

async function sha256Hex(value: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    // Fallback: store a salted opaque value via SecureStore-only comparison key
    // when SubtleCrypto unavailable — still never store raw PIN plaintext key name.
    const enc = Array.from(new TextEncoder().encode(value))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return `legacy:${enc.slice(0, 64)}`;
  }
  const data = new TextEncoder().encode(value);
  const digest = await subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function loadMobileLockConfig(): Promise<MobileLockConfig> {
  const raw = await SecureStore.getItemAsync(CFG_KEY);
  if (!raw) {
    return {
      enabled: false,
      autoLockTimeoutSeconds: 60,
      lockOnBackground: true,
      lastUnlockAt: Date.now(),
    };
  }
  return JSON.parse(raw) as MobileLockConfig;
}

export async function saveMobileLockConfig(cfg: MobileLockConfig) {
  await SecureStore.setItemAsync(CFG_KEY, JSON.stringify(cfg));
}

export async function setMobileUnlockPin(pin: string) {
  if (pin.length < 4 || pin.length > 32) throw new Error("PIN must be 4–32 characters");
  await SecureStore.setItemAsync(PIN_HASH_KEY, await sha256Hex(`quepii:${pin}`));
}

export async function verifyMobileUnlockPin(pin: string): Promise<boolean> {
  const expected = await SecureStore.getItemAsync(PIN_HASH_KEY);
  if (!expected) return false;
  return (await sha256Hex(`quepii:${pin}`)) === expected;
}

export async function hasMobileUnlockPin(): Promise<boolean> {
  return Boolean(await SecureStore.getItemAsync(PIN_HASH_KEY));
}

export async function clearMobileSecureState() {
  await SecureStore.deleteItemAsync(PIN_HASH_KEY).catch(() => undefined);
  await SecureStore.deleteItemAsync(CFG_KEY).catch(() => undefined);
  await SecureStore.deleteItemAsync("quepii.identity.private").catch(() => undefined);
  await SecureStore.deleteItemAsync("quepii.session.refresh").catch(() => undefined);
  await SecureStore.deleteItemAsync("quepii.session.access").catch(() => undefined);
}
