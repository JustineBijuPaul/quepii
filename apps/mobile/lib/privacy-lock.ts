/**
 * Mobile app-lock helpers (Module 20).
 * PIN material lives in SecureStore (OS-backed). Biometrics should use
 * LocalAuthentication / BiometricPrompt — never fake biometric success in JS.
 */
import * as SecureStore from "expo-secure-store";

const PIN_KEY = "quepii_app_lock_pin";
const CFG_KEY = "quepii_app_lock_cfg";

export type MobileLockConfig = {
  enabled: boolean;
  autoLockTimeoutSeconds: number;
  lockOnBackground: boolean;
  lastUnlockAt: number;
};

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
  await SecureStore.setItemAsync(PIN_KEY, pin);
}

export async function verifyMobileUnlockPin(pin: string): Promise<boolean> {
  const expected = await SecureStore.getItemAsync(PIN_KEY);
  if (!expected) return false;
  return expected === pin;
}

export async function hasMobileUnlockPin(): Promise<boolean> {
  return Boolean(await SecureStore.getItemAsync(PIN_KEY));
}
