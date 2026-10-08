import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "@noble/hashes/utils";
import { decryptMedia, encryptMedia } from "./index.js";

test("encryptMedia round-trips and rejects tampering", () => {
  const plaintext = new TextEncoder().encode("private photo bytes");
  const sealed = encryptMedia(plaintext);
  const opened = decryptMedia(sealed.ciphertext, sealed.mediaKey, sealed.nonce);
  assert.deepEqual(opened, plaintext);

  const tampered = new Uint8Array(sealed.ciphertext);
  tampered[0] ^= 0xff;
  assert.throws(() => decryptMedia(tampered, sealed.mediaKey, sealed.nonce));
});

test("photo sentinel ciphertext does not contain the plaintext marker", () => {
  const marker = "QUEPII_PHOTO_E2EE_SENTINEL_2026";
  const plain = new TextEncoder().encode(marker);
  const sealed = encryptMedia(plain);
  assert.equal(new TextDecoder().decode(sealed.ciphertext).includes(marker), false);
  assert.throws(() => decryptMedia(sealed.ciphertext, randomBytes(32), sealed.nonce));
});

test("video sentinel ciphertext does not contain the plaintext marker", () => {
  const marker = "QUEPII_VIDEO_E2EE_SENTINEL_2026";
  const plain = new TextEncoder().encode(marker);
  const sealed = encryptMedia(plain);
  assert.equal(new TextDecoder().decode(sealed.ciphertext).includes(marker), false);
  assert.throws(() => decryptMedia(sealed.ciphertext, randomBytes(32), sealed.nonce));
});

test("snap sentinel ciphertext does not contain the plaintext marker", () => {
  const marker = "QUEPII_SNAP_E2EE_SENTINEL_2026";
  const plain = new TextEncoder().encode(marker);
  const sealed = encryptMedia(plain);
  assert.equal(new TextDecoder().decode(sealed.ciphertext).includes(marker), false);
  assert.throws(() => decryptMedia(sealed.ciphertext, randomBytes(32), sealed.nonce));
  const tampered = new Uint8Array(sealed.ciphertext);
  tampered[0] ^= 0xff;
  assert.throws(() => decryptMedia(tampered, sealed.mediaKey, sealed.nonce));
  assert.equal(new TextDecoder().decode(decryptMedia(sealed.ciphertext, sealed.mediaKey, sealed.nonce)), marker);
});

test("voice sentinel ciphertext does not contain the plaintext marker", () => {
  const marker = "QUEPII_VOICE_E2EE_SENTINEL_2026";
  const plain = new TextEncoder().encode(marker);
  const sealed = encryptMedia(plain);
  assert.equal(new TextDecoder().decode(sealed.ciphertext).includes(marker), false);
  assert.equal(new TextDecoder().decode(sealed.nonce).includes(marker), false);
  assert.throws(() => decryptMedia(sealed.ciphertext, randomBytes(32), sealed.nonce));
  assert.equal(new TextDecoder().decode(decryptMedia(sealed.ciphertext, sealed.mediaKey, sealed.nonce)), marker);
});
