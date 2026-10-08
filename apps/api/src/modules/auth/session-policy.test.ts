import assert from "node:assert/strict";
import { test } from "node:test";
import { sessionIdleExpired } from "./session-policy.js";

test("session stays alive inside the idle window", () => {
  const now = new Date("2026-10-08T12:00:00.000Z");
  const last = new Date(now.getTime() - 13 * 24 * 60 * 60 * 1000);
  assert.equal(sessionIdleExpired(last, now, 14 * 24 * 60 * 60), false);
});

test("session idles out after the configured window", () => {
  const now = new Date("2026-10-08T12:00:00.000Z");
  const last = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);
  assert.equal(sessionIdleExpired(last, now, 14 * 24 * 60 * 60), true);
  assert.equal(sessionIdleExpired(null, now, 60), false);
});
