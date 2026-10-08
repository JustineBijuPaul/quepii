import assert from "node:assert/strict";
import { test } from "node:test";
import { applyReceipt, mergeDelivery, upsertByMessageId } from "./sync-state.js";

test("mergeDelivery never regresses read → sent", () => {
  assert.equal(mergeDelivery("read", "sent"), "read");
  assert.equal(mergeDelivery("delivered", "sent"), "delivered");
  assert.equal(mergeDelivery("sent", "delivered"), "delivered");
  assert.equal(mergeDelivery("queued", "sent"), "sent");
});

test("applyReceipt advances sent to read and ignores a later sent", () => {
  const once = applyReceipt(
    [{ message_id: "a", delivery: "sent" as const }],
    "a",
    "read",
  );
  assert.equal(once[0]?.delivery, "read");
  const held = applyReceipt(once, "a", "delivered");
  assert.equal(held[0]?.delivery, "read");
  const other = applyReceipt(held, "missing", "delivered");
  assert.equal(other[0]?.delivery, "read");
});

test("upsertByMessageId deduplicates and prefers newer fields", () => {
  const a = [
    { message_id: "1", created_at: "2026-01-01T00:00:00.000Z", body: "a" },
    { message_id: "2", created_at: "2026-01-02T00:00:00.000Z", body: "b" },
  ];
  const merged = upsertByMessageId(a, [
    { message_id: "1", created_at: "2026-01-01T00:00:00.000Z", body: "a2" },
    { message_id: "3", created_at: "2026-01-03T00:00:00.000Z", body: "c" },
  ]);
  assert.equal(merged.length, 3);
  assert.equal(merged.find((m) => m.message_id === "1")?.body, "a2");
  assert.equal(merged[0]?.message_id, "3");
});
