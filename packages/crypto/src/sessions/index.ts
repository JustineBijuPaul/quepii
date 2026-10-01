/**
 * Session establishment API surface for Signal-compatible protocol.
 * Concrete session state must live only on trusted endpoints.
 */

export interface PreKeyBundle {
  deviceId: string;
  identityKey: Uint8Array;
  /** Defaults to ed25519 when omitted. */
  identityAlgorithm?: string;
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
  /** Establish outbound session from a prekey bundle (X3DH + symmetric ratchet). */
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
 * Placeholder until a MessagingProtocol is injected.
 * Production clients use X3DHSessionProtocol (Noble) or libsignal after Gate 1.
 */
export class UnconfiguredProtocol implements MessagingProtocol {
  processPreKeyBundle(): Promise<void> {
    return Promise.reject(new Error("MessagingProtocol not configured — use X3DHSessionProtocol or libsignal"));
  }
  encrypt(): Promise<{ ciphertext: Uint8Array; protocolHeader: Uint8Array }> {
    return Promise.reject(new Error("MessagingProtocol not configured — use X3DHSessionProtocol or libsignal"));
  }
  decrypt(): Promise<Uint8Array> {
    return Promise.reject(new Error("MessagingProtocol not configured — use X3DHSessionProtocol or libsignal"));
  }
}

export {
  X3DHSessionProtocol,
  MemorySessionStore,
  SESSION_PROTOCOL_VERSION,
  type DeviceCryptoStore,
  type LocalPreKeyMaterial,
  type SessionStateLabel,
} from "./x3dh.js";
