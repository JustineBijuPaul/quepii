import assert from "node:assert/strict";
import { test } from "node:test";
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
