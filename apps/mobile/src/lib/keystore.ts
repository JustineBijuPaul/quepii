/**
 * Module 44/48 — Mobile device keystore + durable E2EE sessions.
 * Private keys never leave the device (SecureStore).
 */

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
import { Platform } from "react-native";
import { createSecureStore } from "./secure-storage";
import { SecureSessionStore } from "./session-store";
import {
  DEVICE_PUBLIC_KEY,
  IDENTITY_PRIV_KEY,
  OTP_PRIV_KEY,
  SPK_PRIV_KEY,
  getDeviceId,
  setDeviceId,
} from "./session";

type StoredBundle = {
  identity: { algorithm: string; publicKey: string; privateKey: string };
  signedPreKey: {
    keyId: number;
    publicKey: string;
    privateKey: string;
    signature: string;
  };
  oneTimePreKeys: Array<{ keyId: number; publicKey: string; privateKey: string }>;
};

let sessionStore: SessionStore = new SecureSessionStore();
let protocol: X3DHSessionProtocol | null = null;

async function loadBundle(): Promise<StoredBundle | null> {
  const store = createSecureStore();
  const raw = await store.getItem(DEVICE_PUBLIC_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredBundle;
  } catch {
    return null;
  }
}

async function saveBundle(bundle: StoredBundle): Promise<void> {
  const store = createSecureStore();
  await store.setItem(DEVICE_PUBLIC_KEY, JSON.stringify(bundle));
  await store.setItem(IDENTITY_PRIV_KEY, bundle.identity.privateKey);
  await store.setItem(
    SPK_PRIV_KEY,
    JSON.stringify({
      keyId: bundle.signedPreKey.keyId,
      privateKey: bundle.signedPreKey.privateKey,
    }),
  );
  await store.setItem(
    OTP_PRIV_KEY,
    JSON.stringify(
      bundle.oneTimePreKeys.map((o) => ({
        keyId: o.keyId,
        privateKey: o.privateKey,
      })),
    ),
  );
}

function toMaterial(stored: StoredBundle): {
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

function deviceStoreFrom(stored: StoredBundle): DeviceCryptoStore {
  return {
    async getIdentity() {
      return toMaterial(stored).identity;
    },
    async getLocalPreKeys() {
      return toMaterial(stored).prekeys;
    },
    async consumeOneTimePreKey(keyId: number) {
      stored.oneTimePreKeys = stored.oneTimePreKeys.filter((o) => o.keyId !== keyId);
      await saveBundle(stored);
    },
  };
}

export async function loadOrCreateDeviceKeys(): Promise<{
  deviceId: string | null;
  publicDevicePayload: {
    device_id?: string;
    identity_key: { algorithm: string; public_key: string };
    signed_pre_key: { key_id: number; public_key: string; signature: string };
    one_time_pre_keys: Array<{ key_id: number; public_key: string }>;
  };
}> {
  let stored = await loadBundle();
  if (!stored) {
    const identity = generateIdentityKeyPair();
    const signed = generateSignedPreKey(identity.privateKey, 1);
    const otps = generateOneTimePreKeys(20, 1);
    stored = {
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
      oneTimePreKeys: otps.map((o) => ({
        keyId: o.keyId,
        publicKey: encodePublicKey(o.publicKey),
        privateKey: encodePublicKey(o.privateKey),
      })),
    };
    await saveBundle(stored);
  } else if (stored.oneTimePreKeys.length < 5) {
    const start = stored.oneTimePreKeys.reduce((m, o) => Math.max(m, o.keyId), 0) + 1;
    const fresh = generateOneTimePreKeys(20, start);
    stored.oneTimePreKeys = [
      ...stored.oneTimePreKeys,
      ...fresh.map((o) => ({
        keyId: o.keyId,
        publicKey: encodePublicKey(o.publicKey),
        privateKey: encodePublicKey(o.privateKey),
      })),
    ];
    await saveBundle(stored);
  }

  const deviceId = await getDeviceId();
  return {
    deviceId,
    publicDevicePayload: {
      device_id: deviceId ?? undefined,
      identity_key: {
        algorithm: stored.identity.algorithm,
        public_key: stored.identity.publicKey,
      },
      signed_pre_key: {
        key_id: stored.signedPreKey.keyId,
        public_key: stored.signedPreKey.publicKey,
        signature: stored.signedPreKey.signature,
      },
      one_time_pre_keys: stored.oneTimePreKeys.map((o) => ({
        key_id: o.keyId,
        public_key: o.publicKey,
      })),
    },
  };
}

export async function bindDeviceId(id: string): Promise<void> {
  await setDeviceId(id);
}

export async function getMessagingProtocol(): Promise<X3DHSessionProtocol> {
  if (protocol) return protocol;
  const stored = await loadBundle();
  if (!stored) throw new Error("SESSION_INVALID: device keys not initialized");
  protocol = new X3DHSessionProtocol(sessionStore, deviceStoreFrom(stored));
  return protocol;
}

export async function resetMessagingProtocol(): Promise<void> {
  protocol = null;
  sessionStore = new SecureSessionStore();
}

export function encodeBytes(bytes: Uint8Array): string {
  return encodePublicKey(bytes);
}

export function decodeBytes(encoded: string): Uint8Array {
  return decodePublicKey(encoded);
}

export function devicePlatform(): "ios" | "android" {
  return Platform.OS === "ios" ? "ios" : "android";
}

export function deviceDisplayName(): string {
  return Platform.OS === "ios" ? "Quepii iOS" : "Quepii Android";
}
