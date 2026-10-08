import assert from "node:assert/strict";
import { test } from "node:test";
import { deliverPush, pushRetryDelaySeconds, resolvePushProvider, sanitizePushBody } from "./push-adapters.js";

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

test("sanitizePushBody drops plaintext and keeps generic labels", () => {
  assert.equal(sanitizePushBody("New voice message"), "New voice message");
  assert.equal(sanitizePushBody("QUEPII_NOTIFICATION_E2EE_SENTINEL_2026"), "New activity");
  assert.equal(sanitizePushBody(undefined), "New activity");
});

test("resolvePushProvider keeps web and Expo tokens off the FCM path", () => {
  assert.equal(resolvePushProvider("web_push", "https://push.example/sub"), "webpush");
  assert.equal(resolvePushProvider("fcm", "ExponentPushToken[abc]"), "expo");
  assert.equal(resolvePushProvider("apns", "device-token"), "apns");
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
