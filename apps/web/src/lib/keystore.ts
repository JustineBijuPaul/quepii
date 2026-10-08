import {
  X3DHSessionProtocol,
  decodePublicKey,
  encodePublicKey,
  generateIdentityKeyPair,
  generateOneTimePreKeys,
  generateSignedPreKey,
  type DeviceCryptoStore,
  type IdentityKeyPair,
  type LocalPreKeyMaterial,
  type SessionStore,
} from "@quepii/crypto";
import { IndexedDbSessionStore, wipeSessionStore } from "./session-store";

const DB_NAME = "quepii-crypto-v1";
const STORE = "keys";

/**
 * Web cryptographic material store.
 *
 * Private keys stay in IndexedDB on this origin (never uploaded).
 * Production hardening: wrap with WebAuthn / non-extractable Web Crypto keys (OD-003).
 * Do NOT put private keys in localStorage, Redux, cookies, or URLs.
 */

interface StoredDeviceKeys {
  deviceId: string;
  identity: { algorithm: string; publicKey: string; privateKey: string };
  signedPreKey: {
    keyId: number;
    publicKey: string;
    privateKey: string;
    signature: string;
  };
  oneTimePreKeys: Array<{ keyId: number; publicKey: string; privateKey: string }>;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** Durable ratchet store (Module 44) — survives refresh/restart. */
let sessionStore: SessionStore = new IndexedDbSessionStore();
let protocol: X3DHSessionProtocol | null = null;

function toMaterial(stored: StoredDeviceKeys): {
  identity: IdentityKeyPair;
  prekeys: LocalPreKeyMaterial;
} {
  return {
    identity: {
      algorithm: stored.identity.algorithm,
      publicKey: decodePublicKey(stored.identity.publicKey),
      privateKey: decodePublicKey(stored.identity.privateKey),
    },
    prekeys: {
      signedPreKey: {
        keyId: stored.signedPreKey.keyId,
        publicKey: decodePublicKey(stored.signedPreKey.publicKey),
        privateKey: decodePublicKey(stored.signedPreKey.privateKey),
      },
      oneTimePreKeys: new Map(
        stored.oneTimePreKeys.map((o) => [
          o.keyId,
          {
            publicKey: decodePublicKey(o.publicKey),
            privateKey: decodePublicKey(o.privateKey),
          },
        ]),
      ),
    },
  };
}

function deviceStoreFrom(stored: StoredDeviceKeys): DeviceCryptoStore {
  return {
    async getIdentity() {
      return toMaterial(stored).identity;
    },
    async getLocalPreKeys() {
      return toMaterial(stored).prekeys;
    },
    async consumeOneTimePreKey(keyId: number) {
      stored.oneTimePreKeys = stored.oneTimePreKeys.filter((o) => o.keyId !== keyId);
      await idbSet("device", stored);
    },
  };
}

export async function loadOrCreateDeviceKeys(): Promise<{
  deviceId: string | null;
  identity: IdentityKeyPair;
  signed: ReturnType<typeof generateSignedPreKey>;
  oneTimePreKeys: ReturnType<typeof generateOneTimePreKeys>;
  publicDevicePayload: {
    device_id?: string;
    identity_key: { algorithm: string; public_key: string };
    signed_pre_key: { key_id: number; public_key: string; signature: string };
    one_time_pre_keys: Array<{ key_id: number; public_key: string }>;
  };
}> {
  const existing = await idbGet<StoredDeviceKeys>("device");
  if (existing) {
    const material = toMaterial(existing);
    // Top up OTKs if depleted
    let otps = existing.oneTimePreKeys;
    if (otps.length < 5) {
      const start = otps.reduce((m, o) => Math.max(m, o.keyId), 0) + 1;
      const fresh = generateOneTimePreKeys(20, start);
      otps = [
        ...otps,
        ...fresh.map((o) => ({
          keyId: o.keyId,
          publicKey: encodePublicKey(o.publicKey),
          privateKey: encodePublicKey(o.privateKey),
        })),
      ];
      existing.oneTimePreKeys = otps;
      await idbSet("device", existing);
    }
    const signed = {
      keyId: existing.signedPreKey.keyId,
      publicKey: decodePublicKey(existing.signedPreKey.publicKey),
      privateKey: decodePublicKey(existing.signedPreKey.privateKey),
      signature: decodePublicKey(existing.signedPreKey.signature),
    };
    const oneTimePreKeys = otps.map((o) => ({
      keyId: o.keyId,
      publicKey: decodePublicKey(o.publicKey),
      privateKey: decodePublicKey(o.privateKey),
    }));
    return {
      deviceId: existing.deviceId || null,
      identity: material.identity,
      signed,
      oneTimePreKeys,
      publicDevicePayload: {
        device_id: existing.deviceId || undefined,
        identity_key: {
          algorithm: existing.identity.algorithm,
          public_key: existing.identity.publicKey,
        },
        signed_pre_key: {
          key_id: signed.keyId,
          public_key: encodePublicKey(signed.publicKey),
          signature: encodePublicKey(signed.signature),
        },
        one_time_pre_keys: oneTimePreKeys.map((o) => ({
          key_id: o.keyId,
          public_key: encodePublicKey(o.publicKey),
        })),
      },
    };
  }

  const identity = generateIdentityKeyPair();
  const signed = generateSignedPreKey(identity.privateKey, 1);
  const oneTimePreKeys = generateOneTimePreKeys(20, 1);
  const stored: StoredDeviceKeys = {
    deviceId: "",
    identity: {
      algorithm: identity.algorithm,
      publicKey: encodePublicKey(identity.publicKey),
      privateKey: encodePublicKey(identity.privateKey),
    },
    signedPreKey: {
      keyId: signed.keyId,
      publicKey: encodePublicKey(signed.publicKey),
      privateKey: encodePublicKey(signed.privateKey),
      signature: encodePublicKey(signed.signature),
    },
    oneTimePreKeys: oneTimePreKeys.map((o) => ({
      keyId: o.keyId,
      publicKey: encodePublicKey(o.publicKey),
      privateKey: encodePublicKey(o.privateKey),
    })),
  };
  await idbSet("device", stored);

  return {
    deviceId: null,
    identity,
    signed,
    oneTimePreKeys,
    publicDevicePayload: {
      identity_key: {
        algorithm: identity.algorithm,
        public_key: encodePublicKey(identity.publicKey),
      },
      signed_pre_key: {
        key_id: signed.keyId,
        public_key: encodePublicKey(signed.publicKey),
        signature: encodePublicKey(signed.signature),
      },
      one_time_pre_keys: oneTimePreKeys.map((o) => ({
        key_id: o.keyId,
        public_key: encodePublicKey(o.publicKey),
      })),
    },
  };
}

export async function getLocalDeviceId(): Promise<string | null> {
  const existing = await idbGet<StoredDeviceKeys>("device");
  return existing?.deviceId || null;
}

export async function bindDeviceId(deviceId: string): Promise<void> {
  const existing = await idbGet<StoredDeviceKeys>("device");
  if (!existing) return;
  existing.deviceId = deviceId;
  await idbSet("device", existing);
}

export async function getMessagingProtocol(): Promise<X3DHSessionProtocol> {
  if (protocol) return protocol;
  const stored = await idbGet<StoredDeviceKeys>("device");
  if (!stored) {
    throw new Error("SESSION_INVALID: device keys not initialized");
  }
  protocol = new X3DHSessionProtocol(sessionStore, deviceStoreFrom(stored));
  return protocol;
}

export async function resetSessionMemory(): Promise<void> {
  protocol = null;
  await wipeSessionStore().catch(() => undefined);
  sessionStore = new IndexedDbSessionStore();
}

/** Wipe IndexedDB crypto material (logout / device revoke). Not forensic erase. */
export async function wipeDeviceKeys(): Promise<void> {
  protocol = null;
  await wipeSessionStore().catch(() => undefined);
  sessionStore = new IndexedDbSessionStore();
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

export function encodeBytes(bytes: Uint8Array): string {
  return encodePublicKey(bytes);
}

export function decodeBytes(encoded: string): Uint8Array {
  return decodePublicKey(encoded);
}
