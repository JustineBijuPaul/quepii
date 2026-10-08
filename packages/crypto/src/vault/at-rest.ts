import { gcm } from "@noble/ciphers/aes";
import { randomBytes } from "@noble/hashes/utils";

/** Encrypt bytes for local storage. The key stays in the platform keystore. */
export function sealAtRest(key: Uint8Array, plain: Uint8Array): Uint8Array {
  if (key.length !== 32) throw new Error("CRYPTO_VERIFICATION_FAILED: wrapping key length");
  const iv = randomBytes(12);
  const ct = gcm(key, iv).encrypt(plain);
  const out = new Uint8Array(12 + ct.length);
  out.set(iv, 0);
  out.set(ct, 12);
  return out;
}

export function openAtRest(key: Uint8Array, blob: Uint8Array): Uint8Array {
  if (key.length !== 32 || blob.length < 13) {
    throw new Error("CRYPTO_VERIFICATION_FAILED: sealed blob");
  }
  return gcm(key, blob.slice(0, 12)).decrypt(blob.slice(12));
}
