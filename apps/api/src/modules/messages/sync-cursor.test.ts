import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeSyncCursor, encodeSyncCursor, parseAnyCursor } from "./sync-cursor.js";

test("opaque cursor round-trip", () => {
  const token = encodeSyncCursor({
    v: 1,
    t: "2026-10-01T00:00:00.000Z",
    i: "11111111-1111-1111-1111-111111111111",
    c: "22222222-2222-2222-2222-222222222222",
  });
  assert.equal(token.includes("|"), false);
  const decoded = decodeSyncCursor(token);
  assert.equal(decoded.i, "11111111-1111-1111-1111-111111111111");
});

test("rejects cross-conversation cursor", () => {
  const token = encodeSyncCursor({
    v: 1,
    t: "2026-10-01T00:00:00.000Z",
    i: "11111111-1111-1111-1111-111111111111",
    c: "22222222-2222-2222-2222-222222222222",
  });
  assert.throws(
    () => decodeSyncCursor(token, "33333333-3333-3333-3333-333333333333"),
    /not valid for this conversation/,
  );
});

test("legacy pipe cursor still parses", () => {
  const parsed = parseAnyCursor("2026-10-01T00:00:00.000Z|11111111-1111-1111-1111-111111111111");
  assert.equal(parsed?.i, "11111111-1111-1111-1111-111111111111");
});
