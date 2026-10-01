import { gcm } from "@noble/ciphers/aes";
import { sha256 } from "@noble/hashes/sha2";
import { randomBytes } from "@noble/hashes/utils";

export interface EncryptedMedia {
  ciphertext: Uint8Array;
  mediaKey: Uint8Array;
  nonce: Uint8Array;
  ciphertextHash: Uint8Array;
}

/**
 * Media encryption: AES-256-GCM on the trusted endpoint.
 * Media keys MUST NOT be stored beside ciphertext on the server (CRYPTOGRAPHY_SPEC / DATA_CLASSIFICATION).
 * INV: if encryption fails → DO NOT SEND plaintext fallback.
 */
export function encryptMedia(plaintext: Uint8Array): EncryptedMedia {
  const mediaKey = randomBytes(32);
  const nonce = randomBytes(12);
  const aes = gcm(mediaKey, nonce);
  const ciphertext = aes.encrypt(plaintext);
  const ciphertextHash = sha256(ciphertext);
  return { ciphertext, mediaKey, nonce, ciphertextHash };
}

export function decryptMedia(
  ciphertext: Uint8Array,
  mediaKey: Uint8Array,
  nonce: Uint8Array,
): Uint8Array {
  const aes = gcm(mediaKey, nonce);
  return aes.decrypt(ciphertext);
}
