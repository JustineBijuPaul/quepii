/**
 * Module 99 — cryptographic interoperability regression.
 * Web and mobile both use @quepii/crypto; this proves shared ciphertext compatibility.
 * Device-to-device UI paths remain NOT VERIFIED without physical devices.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  generateIdentityKeyPair,
  encodePublicKey,
  decodePublicKey,
  sealPayload,
  openPayload,
  encryptMedia,
  decryptMedia,
  randomBytes,
} from "../index.js";

const SENTINEL = "QUEPII_CROSS_PLATFORM_PRIVATE_SENTINEL_99_12345";

test("99 message seal/open roundtrip (web↔mobile shared lib)", () => {
  const key = randomBytes(32);
  const sealed = sealPayload(new TextEncoder().encode(SENTINEL), key);
  const opened = openPayload(sealed.ciphertext, key, sealed.nonce);
  assert.equal(new TextDecoder().decode(opened), SENTINEL);
  // Wire encoding used by API clients (base64url over the wire)
  const b64ct = Buffer.from(sealed.ciphertext).toString("base64url");
  const b64n = Buffer.from(sealed.nonce).toString("base64url");
  const ct = Buffer.from(b64ct, "base64url");
  const n = Buffer.from(b64n, "base64url");
  const again = openPayload(ct, key, n);
  assert.equal(new TextDecoder().decode(again), SENTINEL);
});

test("99 media encrypt/decrypt roundtrip", () => {
  const plain = new TextEncoder().encode(SENTINEL);
  const sealed = encryptMedia(plain);
  const opened = decryptMedia(sealed.ciphertext, sealed.mediaKey, sealed.nonce);
  assert.equal(new TextDecoder().decode(opened), SENTINEL);
  assert.equal(Buffer.from(sealed.ciphertextHash).length, 32);
});

test("99 identity public keys encode/decode stably", () => {
  const id = generateIdentityKeyPair();
  const enc = encodePublicKey(id.publicKey);
  const dec = decodePublicKey(enc);
  assert.deepEqual(Buffer.from(dec), Buffer.from(id.publicKey));
});
