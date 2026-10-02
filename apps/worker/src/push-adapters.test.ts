import assert from "node:assert/strict";
import { test } from "node:test";
import { deliverPush, pushRetryDelaySeconds } from "./push-adapters.js";

test("pushRetryDelaySeconds bounded", () => {
  assert.ok(pushRetryDelaySeconds(1, 0) >= 2);
  assert.ok(pushRetryDelaySeconds(20, 1) <= 305);
});

test("deliverPush missing token is permanent", async () => {
  const r = await deliverPush({
    provider: "fcm",
    token: "",
    payload: { type: "NEW_MESSAGE" },
  });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.permanent, true);
});

test("deliverPush without credentials is non-permanent", async () => {
  const prev = process.env.FCM_SERVER_KEY;
  delete process.env.FCM_SERVER_KEY;
  const r = await deliverPush({
    provider: "fcm",
    token: "tok",
    payload: { type: "NEW_MESSAGE" },
  });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.permanent, false);
  if (prev) process.env.FCM_SERVER_KEY = prev;
});
