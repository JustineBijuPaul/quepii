import assert from "node:assert/strict";
import { test } from "node:test";
import { color, copy, tokens } from "./index.js";

test("accent matches brand green", () => {
  assert.equal(color.accent, "#3ecf8e");
  assert.equal(tokens.color.bg0, "#0f1419");
});

test("delivery labels are stable cross-platform", () => {
  assert.equal(copy.delivery.queued, "Offline · queued");
  assert.equal(copy.security.encrypted, "End-to-end encrypted");
});
