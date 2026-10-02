/**
 * Platform secure storage boundary (DEVICE_MODEL / SECURITY_MODEL).
 * Production uses expo-secure-store → Android Keystore / iOS Keychain.
 * Never store private keys or refresh tokens in AsyncStorage/plaintext.
 */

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

/** Lazy-load expo-secure-store so Node unit tests never import react-native. */
export class ExpoKeychainSecureStore implements SecureStore {
  private async mod() {
    return import("expo-secure-store");
  }

  async setItem(key: string, value: string) {
    const ExpoSecureStore = await this.mod();
    await ExpoSecureStore.setItemAsync(key, value, {
      keychainAccessible: ExpoSecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  }
  async getItem(key: string) {
    const ExpoSecureStore = await this.mod();
    return ExpoSecureStore.getItemAsync(key);
  }
  async deleteItem(key: string) {
    const ExpoSecureStore = await this.mod();
    await ExpoSecureStore.deleteItemAsync(key);
  }
}

/** Shared in-memory store so testMode callers share state within a process. */
let testStoreSingleton: InMemorySecureStore | null = null;

export function createSecureStore(testMode = false): SecureStore {
  if (testMode) {
    if (!testStoreSingleton) testStoreSingleton = new InMemorySecureStore();
    return testStoreSingleton;
  }
  return new ExpoKeychainSecureStore();
}

/** Reset test singleton (unit tests only). */
export function resetTestSecureStore(): void {
  testStoreSingleton = new InMemorySecureStore();
}

export const PRIVATE_KEY_STORAGE_KEY = "quepii.identity.private";
export const REFRESH_TOKEN_STORAGE_KEY = "quepii.session.refresh";
export const ACCESS_TOKEN_STORAGE_KEY = "quepii.session.access";
