import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "@noble/hashes/utils";
import { openAtRest, sealAtRest } from "./at-rest.js";

test("at-rest seal hides the plaintext and round-trips", () => {
  const key = randomBytes(32);
  const plain = new TextEncoder().encode("device-private-key");
  const sealed = sealAtRest(key, plain);
  assert.equal(new TextDecoder().decode(sealed).includes("device-private-key"), false);
  assert.equal(new TextDecoder().decode(openAtRest(key, sealed)), "device-private-key");
});

test("at-rest seal rejects a tampered blob", () => {
  const key = randomBytes(32);
  const sealed = sealAtRest(key, new TextEncoder().encode("secret"));
  sealed[20] ^= 1;
  assert.throws(() => openAtRest(key, sealed));
});
