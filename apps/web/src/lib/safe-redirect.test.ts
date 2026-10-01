import assert from "node:assert/strict";
import { test } from "node:test";
import { safeInternalPath } from "./safe-redirect.js";

test("rejects open redirects", () => {
  assert.equal(safeInternalPath("https://attacker.example"), null);
  assert.equal(safeInternalPath("//attacker.example"), null);
  assert.equal(safeInternalPath("\\\\evil"), null);
  assert.equal(safeInternalPath("https://evil.com/path"), null);
});

test("allows internal paths", () => {
  assert.equal(safeInternalPath("/chat"), "/chat");
  assert.equal(safeInternalPath("/settings?tab=privacy"), "/settings?tab=privacy");
});
