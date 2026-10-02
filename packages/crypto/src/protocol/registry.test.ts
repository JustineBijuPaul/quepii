import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CURRENT_CRYPTO_PROTOCOL_VERSION,
  doubleRatchetStatus,
  getCurrentCryptoProtocol,
  isProtocolSupported,
} from "./registry.js";
import { listRecoveryOptions, planMigration } from "./migration.js";

test("current protocol is X3DH + symmetric ratchet v1", () => {
  const current = getCurrentCryptoProtocol();
  assert.equal(CURRENT_CRYPTO_PROTOCOL_VERSION, 1);
  assert.equal(current.capabilities.x3dh, true);
  assert.equal(current.capabilities.symmetric_ratchet, true);
  assert.equal(current.capabilities.double_ratchet_dh, false);
  assert.equal(current.status, "CURRENT");
});

test("Module 70 Double Ratchet is BLOCKED (Gate 1)", () => {
  const dr = doubleRatchetStatus();
  assert.equal(dr.status, "BLOCKED");
  assert.match(dr.reason, /libsignal|Gate 1/i);
  assert.equal(isProtocolSupported(2), false);
});

test("migration v1→v2 preserves old state (not safe to retire)", () => {
  const plan = planMigration(1, 2);
  assert.equal(plan.safe_to_retire_old, false);
  assert.equal(plan.status, "UNSUPPORTED");
  assert.equal(plan.strategy, "blocked_pending_gate1");
});

test("recovery options never include admin private-key recovery", () => {
  const opts = listRecoveryOptions({
    hasLocalSession: true,
    deviceRevoked: true,
    protocolVersion: 1,
  });
  assert.ok(opts.includes("reestablish_session"));
  assert.ok(opts.includes("blocked_key_backup"));
  assert.ok(!opts.some((o) => String(o).includes("admin")));
});
