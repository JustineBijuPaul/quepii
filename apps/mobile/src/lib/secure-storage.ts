/**
 * Platform secure storage boundary (DEVICE_MODEL / SECURITY_MODEL).
 * Production uses expo-secure-store → Android Keystore / iOS Keychain.
 * Never store private keys or refresh tokens in AsyncStorage/plaintext.
 */
import * as ExpoSecureStore from "expo-secure-store";

export interface SecureStore {
  setItem(key: string, value: string): Promise<void>;
  getItem(key: string): Promise<string | null>;
  deleteItem(key: string): Promise<void>;
}

export class InMemorySecureStore implements SecureStore {
  private map = new Map<string, string>();
  async setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  async getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  async deleteItem(key: string) {
    this.map.delete(key);
  }
}

export class ExpoKeychainSecureStore implements SecureStore {
  async setItem(key: string, value: string) {
    await ExpoSecureStore.setItemAsync(key, value, {
      keychainAccessible: ExpoSecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  }
  async getItem(key: string) {
    return ExpoSecureStore.getItemAsync(key);
  }
  async deleteItem(key: string) {
    await ExpoSecureStore.deleteItemAsync(key);
  }
}

export function createSecureStore(testMode = false): SecureStore {
  if (testMode) return new InMemorySecureStore();
  return new ExpoKeychainSecureStore();
}

export const PRIVATE_KEY_STORAGE_KEY = "quepii.identity.private";
export const REFRESH_TOKEN_STORAGE_KEY = "quepii.session.refresh";
export const ACCESS_TOKEN_STORAGE_KEY = "quepii.session.access";
