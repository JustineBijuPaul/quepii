import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "../identity/index.js";
import { buildEnvelope, openPayload, sealPayload } from "./index.js";

test("sealPayload fails closed on wrong key / tamper", () => {
  const key = randomBytes(32);
  const plaintext = new TextEncoder().encode("hello partner");
  const sealed = sealPayload(plaintext, key);
  assert.deepEqual(openPayload(sealed.ciphertext, key, sealed.nonce), plaintext);

  const wrongKey = randomBytes(32);
  assert.throws(() => openPayload(sealed.ciphertext, wrongKey, sealed.nonce));

  const tampered = new Uint8Array(sealed.ciphertext);
  tampered[2] ^= 1;
  assert.throws(() => openPayload(tampered, key, sealed.nonce));
});

test("buildEnvelope never includes plaintext fields", () => {
  const envelope = buildEnvelope({
    conversation_id: "c",
    sender_device_id: "s",
    recipient_device_id: "r",
    message_id: "m",
    ciphertext: "abc",
    created_at: new Date().toISOString(),
  });
  assert.equal(envelope.version, 1);
  assert.equal("plaintext" in envelope, false);
});
