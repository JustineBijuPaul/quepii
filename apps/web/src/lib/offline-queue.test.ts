import assert from "node:assert/strict";
import { test } from "node:test";
import { classifySendError, nextRetryDelayMs } from "./offline-queue.js";

test("classifySendError: network", () => {
  const c = classifySendError(new Error("Failed to fetch"));
  assert.equal(c.code, "NETWORK");
  assert.equal(c.permanent, false);
  assert.equal(c.auth, false);
});

test("classifySendError: auth pauses retries", () => {
  const c = classifySendError(new Error("HTTP 401 unauthorized"));
  assert.equal(c.auth, true);
  assert.equal(c.permanent, false);
});

test("classifySendError: forbidden is permanent", () => {
  const c = classifySendError(new Error("403 Forbidden"));
  assert.equal(c.permanent, true);
  assert.equal(c.code, "FORBIDDEN");
});

test("classifySendError: rate limited", () => {
  const c = classifySendError(new Error("429 rate limit"));
  assert.equal(c.code, "RATE_LIMITED");
  assert.equal(c.permanent, false);
});

test("classifySendError: validation permanent", () => {
  const c = classifySendError(new Error("400 validation failed"));
  assert.equal(c.permanent, true);
});

test("nextRetryDelayMs: bounded exponential with floor", () => {
  const d1 = nextRetryDelayMs(1);
  const d3 = nextRetryDelayMs(3);
  const d10 = nextRetryDelayMs(10);
  assert.ok(d1 >= 1_000);
  assert.ok(d3 >= d1);
  assert.ok(d10 <= 305_000);
});
