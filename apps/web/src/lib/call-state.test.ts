import assert from "node:assert/strict";
import { test } from "node:test";
import { callStateLabel, reduceCallState } from "./call-state.js";

test("outgoing call happy path", () => {
  let s = reduceCallState("IDLE", "start_outgoing");
  assert.equal(s, "OUTGOING_RINGING");
  s = reduceCallState(s, "accept");
  assert.equal(s, "CONNECTING");
  s = reduceCallState(s, "connected");
  assert.equal(s, "CONNECTED");
  s = reduceCallState(s, "end");
  assert.equal(s, "ENDED");
});

test("incoming reject", () => {
  let s = reduceCallState("IDLE", "incoming");
  s = reduceCallState(s, "reject");
  assert.equal(s, "REJECTED");
  assert.ok(callStateLabel(s).length > 0);
});
