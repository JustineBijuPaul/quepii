import assert from "node:assert/strict";
import { test } from "node:test";
import {
  privacySafeNotificationCopy,
  routeForNotificationData,
} from "./notification-privacy.js";

test("privacySafeNotificationCopy never includes private text", () => {
  const copy = privacySafeNotificationCopy("full", "NEW_MESSAGE");
  assert.ok(copy);
  assert.equal(copy!.body.includes("love"), false);
  assert.match(copy!.body, /message/i);
  assert.equal(privacySafeNotificationCopy("hidden", "NEW_MESSAGE"), null);
});

test("routeForNotificationData maps opaque types", () => {
  assert.equal(routeForNotificationData({ type: "NEW_MESSAGE" }), "/chat");
  assert.equal(routeForNotificationData({ type: "CONNECTION" }), "/connect");
  assert.equal(routeForNotificationData({ type: "UNKNOWN" }), null);
});
