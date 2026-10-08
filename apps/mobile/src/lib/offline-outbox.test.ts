import assert from "node:assert/strict";
import { test } from "node:test";
import { resetTestSecureStore } from "./secure-storage.js";
import {
  clearOutboxMobile,
  enqueueEncryptedMobile,
  flushOutboxMobile,
  listOutboxMobile,
} from "./offline-outbox.js";

test("mobile outbox: enqueue → flush success removes item", async () => {
  resetTestSecureStore();
  await clearOutboxMobile(true);
  await enqueueEncryptedMobile(
    {
      id: "m1",
      conversation_id: "c1",
      recipient_device_id: "d1",
      message_type: "text",
      ciphertext: "cipher-only",
      protocol_version: 1,
    },
    true,
  );
  assert.equal((await listOutboxMobile(true)).length, 1);
  const result = await flushOutboxMobile(async () => undefined, true);
  assert.equal(result.sent, 1);
  assert.deepEqual(result.sent_ids, ["m1"]);
  assert.equal((await listOutboxMobile(true)).length, 0);
});

test("mobile outbox: failed send stays queued with retry", async () => {
  resetTestSecureStore();
  await clearOutboxMobile(true);
  await enqueueEncryptedMobile(
    {
      id: "m2",
      conversation_id: "c1",
      recipient_device_id: "d1",
      message_type: "text",
      ciphertext: "cipher-only",
      protocol_version: 1,
    },
    true,
  );
  const result = await flushOutboxMobile(async () => {
    throw new Error("network");
  }, true);
  assert.equal(result.failed, 1);
  const left = await listOutboxMobile(true);
  assert.equal(left.length, 1);
  assert.equal(left[0]?.status, "RETRY_WAIT");
  assert.ok(!("plaintext" in (left[0] as object)));
});
