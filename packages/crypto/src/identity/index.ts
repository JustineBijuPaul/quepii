import { ed25519, x25519 } from "@noble/curves/ed25519";
import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex, concatBytes, hexToBytes, randomBytes } from "@noble/hashes/utils";

export const IDENTITY_ALGORITHMS = {
  X25519: "x25519",
  ED25519: "ed25519",
} as const;

export interface IdentityKeyPair {
  algorithm: string;
  publicKey: Uint8Array;
  privateKey: Uint8Array;
}

/**
 * INV-CRYPTO-001: Private identity keys never leave the trusted endpoint.
 * This module runs only on clients (or isolated crypto tests).
 */
export function generateIdentityKeyPair(
  algorithm: string = IDENTITY_ALGORITHMS.X25519,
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

export function generateSignedPreKey(identityPrivateKey: Uint8Array, keyId: number) {
  const privateKey = x25519.utils.randomPrivateKey();
  const publicKey = x25519.getPublicKey(privateKey);
  // Sign prekey with Ed25519 derived from identity material hash for interim scaffolding.
  // Production clients MUST use libsignal-compatible signed prekeys per CRYPTOGRAPHY_SPEC.
  const signingSeed = sha256(identityPrivateKey);
  const signature = ed25519.sign(concatBytes(publicKey, uint64Be(keyId)), signingSeed);
  return { keyId, publicKey, privateKey, signature };
}

export function generateOneTimePreKeys(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const privateKey = x25519.utils.randomPrivateKey();
    const publicKey = x25519.getPublicKey(privateKey);
    return { keyId: i + 1, publicKey, privateKey };
  });
}

function bytesToBase64Url(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64url");
  }
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(encoded: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(encoded, "base64url"));
  }
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  const binary = atob(padded + pad);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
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

export { hexToBytes, bytesToHex, randomBytes };
