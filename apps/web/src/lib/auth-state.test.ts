import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canTransitionAuth,
  getAuthState,
  isAuthenticatedState,
  safePostAuthPath,
  setAuthState,
} from "./auth-state.js";

test("auth state transitions", () => {
  setAuthState("BOOTING", { force: true });
  assert.equal(getAuthState(), "BOOTING");
  setAuthState("AUTHENTICATED");
  assert.equal(isAuthenticatedState(), true);
  setAuthState("SESSION_REVOKED");
  assert.equal(isAuthenticatedState(), false);
});

test("impossible auth transitions are rejected in test", () => {
  setAuthState("UNAUTHENTICATED", { force: true });
  assert.throws(() => setAuthState("CONNECTED" as never));
  assert.equal(canTransitionAuth("UNAUTHENTICATED", "AUTHENTICATED"), false);
  assert.equal(canTransitionAuth("UNAUTHENTICATED", "AUTHENTICATING"), true);
  assert.equal(canTransitionAuth("LOGGING_OUT", "UNAUTHENTICATED"), true);
  assert.equal(canTransitionAuth("LOGGING_OUT", "AUTHENTICATED"), false);
});

test("safePostAuthPath only allows connect destinations", () => {
  assert.equal(safePostAuthPath("/connect?token=abc"), "/connect?token=abc");
  assert.equal(safePostAuthPath("/chat"), "/connect");
  assert.equal(safePostAuthPath("https://evil.example/phish"), "/connect");
  assert.equal(safePostAuthPath(null), "/connect");
});
