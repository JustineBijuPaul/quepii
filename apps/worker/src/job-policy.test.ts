import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_JOB_ATTEMPTS,
  deletionBackoffSeconds,
  isUnsafePushOutboxPayload,
  shouldDeadLetter,
} from "./job-policy.js";

test("deletionBackoffSeconds grows then caps", () => {
  const a1 = deletionBackoffSeconds(1, 0);
  const a3 = deletionBackoffSeconds(3, 0);
  const a9 = deletionBackoffSeconds(9, 0);
  assert.ok(a1 < a3);
  assert.equal(a9, 300);
  assert.ok(deletionBackoffSeconds(2, 0.9) >= deletionBackoffSeconds(2, 0));
});

test("shouldDeadLetter after max attempts", () => {
  assert.equal(shouldDeadLetter(MAX_JOB_ATTEMPTS), false);
  assert.equal(shouldDeadLetter(MAX_JOB_ATTEMPTS + 1), true);
});

test("isUnsafePushOutboxPayload rejects sentinels", () => {
  assert.equal(isUnsafePushOutboxPayload(JSON.stringify({ type: "NEW_MESSAGE" })), false);
  assert.equal(
    isUnsafePushOutboxPayload(`{"body":"QUEPII_TEST_PRIVATE_SENTINEL_31_35_12345"}`),
    true,
  );
  assert.equal(isUnsafePushOutboxPayload("QUEPII_PRIVATE_BOUNDARY_26_30_SENTINEL_12345"), true);
  assert.equal(isUnsafePushOutboxPayload("QUEPII_NOTIFICATION_E2EE_SENTINEL_2026"), true);
});
