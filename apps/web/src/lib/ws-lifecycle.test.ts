import assert from "node:assert/strict";
import { test } from "node:test";
import { nextWsState, wsReconnectDelayMs } from "./ws-lifecycle.js";

test("wsReconnectDelayMs is bounded", () => {
  assert.ok(wsReconnectDelayMs(0, 0) >= 700);
  assert.ok(wsReconnectDelayMs(20, 1) <= 30_000 * 1.3);
});

test("nextWsState transitions", () => {
  assert.equal(nextWsState("CONNECTING", "open"), "AUTHENTICATING");
  assert.equal(nextWsState("AUTHENTICATING", "auth_ok"), "AUTHENTICATED");
  assert.equal(nextWsState("AUTHENTICATED", "close"), "RECONNECTING");
  assert.equal(nextWsState("CLOSING", "close"), "DISCONNECTED");
});
