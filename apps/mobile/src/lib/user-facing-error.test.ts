import assert from "node:assert/strict";
import { test } from "node:test";
import { messageSendCopy, userFacingMessage } from "./user-facing-error.js";

test("hides axios/http internals", () => {
  const msg = userFacingMessage(
    Object.assign(new Error("Request failed with status code 503"), { status: 503 }),
  );
  assert.equal(msg.includes("503"), false);
  assert.equal(msg.includes("Axios"), false);
});

test("offline send copy", () => {
  assert.match(messageSendCopy({ offline: true, queued: true }), /offline/i);
});
