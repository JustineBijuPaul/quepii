import assert from "node:assert/strict";
import { test } from "node:test";
import { assertOutboxCiphertextOnly, WEB_STORAGE_INVENTORY } from "./storage-inventory.js";

test("inventory covers secrets and encrypted outbox", () => {
  const ids = new Set(WEB_STORAGE_INVENTORY.map((i) => i.id));
  assert.ok(ids.has("device_keys"));
  assert.ok(ids.has("e2ee_sessions"));
  assert.ok(ids.has("outbox"));
  assert.ok(ids.has("ui_plaintext"));
  const outbox = WEB_STORAGE_INVENTORY.find((i) => i.id === "outbox");
  assert.equal(outbox?.sensitivity, "ENCRYPTED");
  const plain = WEB_STORAGE_INVENTORY.find((i) => i.id === "ui_plaintext");
  assert.equal(plain?.sensitivity, "EPHEMERAL");
});

test("assertOutboxCiphertextOnly rejects plaintext fields", () => {
  assert.doesNotThrow(() =>
    assertOutboxCiphertextOnly({ id: "1", ciphertext: "abc" }),
  );
  assert.throws(() => assertOutboxCiphertextOnly({ id: "1", plaintext: "hi" }));
});
