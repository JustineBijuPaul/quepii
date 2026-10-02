import assert from "node:assert/strict";
import { test } from "node:test";
import { isInactivityExpired, shouldLockOnBackground } from "./app-lock-logic.js";

test("shouldLockOnBackground respects settings", () => {
  assert.equal(shouldLockOnBackground({ enabled: true, lockOnBackground: true }), true);
  assert.equal(shouldLockOnBackground({ enabled: true, lockOnBackground: false }), false);
  assert.equal(shouldLockOnBackground({ enabled: false, lockOnBackground: true }), false);
});

test("isInactivityExpired uses timeout from last unlock", () => {
  const now = 1_000_000;
  assert.equal(
    isInactivityExpired(
      { enabled: true, autoLockTimeoutSeconds: 60, lastUnlockAt: now - 61_000 },
      now,
    ),
    true,
  );
  assert.equal(
    isInactivityExpired(
      { enabled: true, autoLockTimeoutSeconds: 60, lastUnlockAt: now - 10_000 },
      now,
    ),
    false,
  );
  assert.equal(
    isInactivityExpired(
      { enabled: false, autoLockTimeoutSeconds: 1, lastUnlockAt: 0 },
      now,
    ),
    false,
  );
});
