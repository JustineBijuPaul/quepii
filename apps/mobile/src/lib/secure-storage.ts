/**
 * Platform secure storage boundary (DEVICE_MODEL / SECURITY_MODEL).
 * Production MUST use:
 * - Android Keystore
 * - iOS Keychain / Secure Enclave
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

export const PRIVATE_KEY_STORAGE_KEY = "quepii.identity.private";
export const REFRESH_TOKEN_STORAGE_KEY = "quepii.session.refresh";
