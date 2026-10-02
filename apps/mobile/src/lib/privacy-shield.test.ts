import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activateShield,
  deactivateShield,
  getShieldState,
  setShieldState,
} from "./privacy-shield.js";

test("shield state transitions", () => {
  setShieldState("NORMAL");
  activateShield();
  assert.equal(getShieldState(), "SHIELD_ACTIVE");
  deactivateShield();
  assert.equal(getShieldState(), "NORMAL");
  setShieldState("LOCKED");
  activateShield();
  assert.equal(getShieldState(), "LOCKED");
  setShieldState("NORMAL");
});
