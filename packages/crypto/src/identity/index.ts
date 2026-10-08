import {
  ed25519,
  edwardsToMontgomeryPriv,
  edwardsToMontgomeryPub,
  x25519,
} from "@noble/curves/ed25519";
import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex, concatBytes, hexToBytes, randomBytes } from "@noble/hashes/utils";

export const IDENTITY_ALGORITHMS = {
  /** Preferred: Ed25519 identity for SPK signatures; X25519 agreement via Edwards→Montgomery. */
  ED25519: "ed25519",
  /** Legacy ECDH-only identity (cannot verify signed prekeys without a published signing key). */
  X25519: "x25519",
} as const;

export interface IdentityKeyPair {
  algorithm: string;
  publicKey: Uint8Array;
  privateKey: Uint8Array;
}

/**
 * INV-CRYPTO-001: Private identity keys never leave the trusted endpoint.
 * This module runs only on clients (or isolated crypto tests).
 *
 * Default identity is Ed25519 so signed prekeys can be verified with the
 * published identity public key (CRYPTOGRAPHY_SPEC §Identity signatures).
 */
export function generateIdentityKeyPair(
  algorithm: string = IDENTITY_ALGORITHMS.ED25519,
): IdentityKeyPair {
  if (algorithm === IDENTITY_ALGORITHMS.ED25519) {
    const privateKey = ed25519.utils.randomPrivateKey();
    const publicKey = ed25519.getPublicKey(privateKey);
    return { algorithm, publicKey, privateKey };
  }
  if (algorithm === IDENTITY_ALGORITHMS.X25519) {
    const privateKey = x25519.utils.randomPrivateKey();
    const publicKey = x25519.getPublicKey(privateKey);
    return { algorithm, publicKey, privateKey };
  }
  throw new Error(`Unsupported identity algorithm: ${algorithm}`);
}

/** Convert Ed25519 identity material to X25519 for X3DH agreement. */
export function identityToAgreementPrivate(identityPrivateKey: Uint8Array, algorithm: string): Uint8Array {
  if (algorithm === IDENTITY_ALGORITHMS.ED25519) {
    return edwardsToMontgomeryPriv(identityPrivateKey);
  }
  if (algorithm === IDENTITY_ALGORITHMS.X25519) {
    return identityPrivateKey;
  }
  throw new Error(`Unsupported identity algorithm: ${algorithm}`);
}

export function identityToAgreementPublic(identityPublicKey: Uint8Array, algorithm: string): Uint8Array {
  if (algorithm === IDENTITY_ALGORITHMS.ED25519) {
    return edwardsToMontgomeryPub(identityPublicKey);
  }
  if (algorithm === IDENTITY_ALGORITHMS.X25519) {
    return identityPublicKey;
  }
  throw new Error(`Unsupported identity algorithm: ${algorithm}`);
}

function spkSigningPayload(publicKey: Uint8Array, keyId: number): Uint8Array {
  return concatBytes(publicKey, uint64Be(keyId));
}

/**
 * Generate an X25519 signed prekey. Signature is Ed25519 over (spk_public || key_id).
 * Requires an Ed25519 identity private key.
 */
export function generateSignedPreKey(identityPrivateKey: Uint8Array, keyId: number) {
  const privateKey = x25519.utils.randomPrivateKey();
  const publicKey = x25519.getPublicKey(privateKey);
  const signature = ed25519.sign(spkSigningPayload(publicKey, keyId), identityPrivateKey);
  return { keyId, publicKey, privateKey, signature };
}

export function verifySignedPreKey(
  identityPublicKey: Uint8Array,
  signed: { keyId: number; publicKey: Uint8Array; signature: Uint8Array },
): boolean {
  try {
    return ed25519.verify(
      signed.signature,
      spkSigningPayload(signed.publicKey, signed.keyId),
      identityPublicKey,
    );
  } catch {
    return false;
  }
}

export function generateOneTimePreKeys(count: number, startKeyId = 1) {
  return Array.from({ length: count }, (_, i) => {
    const privateKey = x25519.utils.randomPrivateKey();
    const publicKey = x25519.getPublicKey(privateKey);
    return { keyId: startKeyId + i, publicKey, privateKey };
  });
}

function standardBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function standardBase64UrlToBytes(encoded: string): Uint8Array {
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  const binary = atob(padded + pad);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

/**
 * Browser bundles polyfill `Buffer` without Node's `base64url` encoding.
 * Calling `toString("base64url")` throws "Unknown encoding: base64url" and
 * aborts signup after the account is created. Prefer native base64url, then
 * standard base64, then btoa.
 */
function bytesToBase64Url(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    try {
      return Buffer.from(bytes).toString("base64url");
    } catch {
      return Buffer.from(bytes)
        .toString("base64")
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
    }
  }
  return standardBase64Url(bytes);
}

function base64UrlToBytes(encoded: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    try {
      return new Uint8Array(Buffer.from(encoded, "base64url"));
    } catch {
      const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
      const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
      return new Uint8Array(Buffer.from(padded + pad, "base64"));
    }
  }
  return standardBase64UrlToBytes(encoded);
}

export function encodePublicKey(key: Uint8Array): string {
  return bytesToBase64Url(key);
}

export function decodePublicKey(encoded: string): Uint8Array {
  return base64UrlToBytes(encoded);
}

export function randomToken(bytes = 32): string {
  return bytesToBase64Url(randomBytes(bytes));
}

export function fingerprintIdentityKeys(publicKeys: Uint8Array[]): string {
  const digest = sha256(concatBytes(...publicKeys));
  return bytesToHex(digest).toUpperCase().match(/.{1,5}/g)?.join(" ") ?? "";
}

export function hashToken(token: string): string {
  return bytesToHex(sha256(new TextEncoder().encode(token)));
}

function uint64Be(n: number): Uint8Array {
  const out = new Uint8Array(8);
  const view = new DataView(out.buffer);
  view.setBigUint64(0, BigInt(n), false);
  return out;
}

export { hexToBytes, bytesToHex, randomBytes, bytesToBase64Url, base64UrlToBytes };
