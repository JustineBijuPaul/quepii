import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeDelivery, upsertByMessageId } from "./sync-state.js";

test("delivery never regresses", () => {
  assert.equal(mergeDelivery("read", "sent"), "read");
  assert.equal(mergeDelivery("delivered", "queued"), "delivered");
});

test("upsert dedupes", () => {
  const merged = upsertByMessageId(
    [{ message_id: "1", created_at: "2026-01-01T00:00:00.000Z" }],
    [{ message_id: "1", created_at: "2026-01-01T00:00:00.000Z" }],
  );
  assert.equal(merged.length, 1);
});
