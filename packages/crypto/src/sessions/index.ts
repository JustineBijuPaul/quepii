/**
 * Session establishment API surface for Signal-compatible protocol.
 * Concrete Double Ratchet state must live only on trusted endpoints.
 */

export interface PreKeyBundle {
  deviceId: string;
  identityKey: Uint8Array;
  signedPreKey: {
    keyId: number;
    publicKey: Uint8Array;
    signature: Uint8Array;
  };
  oneTimePreKey?: {
    keyId: number;
    publicKey: Uint8Array;
  };
}

export interface SessionStore {
  saveSession(remoteDeviceId: string, record: Uint8Array): Promise<void>;
  loadSession(remoteDeviceId: string): Promise<Uint8Array | null>;
  deleteSession(remoteDeviceId: string): Promise<void>;
}

export interface MessagingProtocol {
  /** Establish outbound session from a prekey bundle (X3DH + Double Ratchet). */
  processPreKeyBundle(bundle: PreKeyBundle): Promise<void>;
  encrypt(remoteDeviceId: string, plaintext: Uint8Array): Promise<{
    ciphertext: Uint8Array;
    protocolHeader: Uint8Array;
  }>;
  decrypt(
    remoteDeviceId: string,
    ciphertext: Uint8Array,
    protocolHeader: Uint8Array,
  ): Promise<Uint8Array>;
}

/**
 * Placeholder protocol adapter. Production MUST inject a libsignal-backed
 * implementation after Gate 1 library validation (CRYPTOGRAPHY_SPEC §Gates).
 */
export class UnconfiguredProtocol implements MessagingProtocol {
  processPreKeyBundle(): Promise<void> {
    return Promise.reject(new Error("MessagingProtocol not configured — use libsignal adapter"));
  }
  encrypt(): Promise<{ ciphertext: Uint8Array; protocolHeader: Uint8Array }> {
    return Promise.reject(new Error("MessagingProtocol not configured — use libsignal adapter"));
  }
  decrypt(): Promise<Uint8Array> {
    return Promise.reject(new Error("MessagingProtocol not configured — use libsignal adapter"));
  }
}
