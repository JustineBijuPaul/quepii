import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getAuthState,
  isAuthenticatedState,
  safePostAuthPath,
  setAuthState,
} from "./auth-state.js";

test("auth state transitions", () => {
  setAuthState("BOOTING");
  assert.equal(getAuthState(), "BOOTING");
  setAuthState("AUTHENTICATED");
  assert.equal(isAuthenticatedState(), true);
  setAuthState("SESSION_REVOKED");
  assert.equal(isAuthenticatedState(), false);
});

test("safePostAuthPath only allows connect destinations", () => {
  assert.equal(safePostAuthPath("/connect?token=abc"), "/connect?token=abc");
  assert.equal(safePostAuthPath("/chat"), "/connect");
  assert.equal(safePostAuthPath("https://evil.example/phish"), "/connect");
  assert.equal(safePostAuthPath(null), "/connect");
});
