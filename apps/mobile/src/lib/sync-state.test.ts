import assert from "node:assert/strict";
import { test } from "node:test";
import { applyReceipt, mergeDelivery, upsertByMessageId } from "./sync-state.js";

test("delivery never regresses", () => {
  assert.equal(mergeDelivery("read", "sent"), "read");
  assert.equal(mergeDelivery("delivered", "queued"), "delivered");
});

test("applyReceipt does not regress read", () => {
  const next = applyReceipt([{ message_id: "a", delivery: "read" as const }], "a", "delivered");
  assert.equal(next[0]?.delivery, "read");
});

test("upsert dedupes", () => {
  const merged = upsertByMessageId(
    [{ message_id: "1", created_at: "2026-01-01T00:00:00.000Z" }],
    [{ message_id: "1", created_at: "2026-01-01T00:00:00.000Z" }],
  );
  assert.equal(merged.length, 1);
});
