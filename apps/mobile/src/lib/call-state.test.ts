import assert from "node:assert/strict";
import { test } from "node:test";
import { callStateLabel, reduceCallState } from "./call-state.js";

test("mobile call state outgoing path", () => {
  let s = reduceCallState("IDLE", "start_outgoing");
  assert.equal(s, "OUTGOING_RINGING");
  s = reduceCallState(s, "accept");
  assert.equal(s, "CONNECTING");
  s = reduceCallState(s, "connected");
  assert.equal(s, "CONNECTED");
  assert.ok(callStateLabel(s));
});
