import assert from "node:assert/strict";
import { test } from "node:test";
import { redactForLog, isSensitiveKey } from "./redact.js";
import { categorizeErrorCode, OpsErrorCategory } from "./error-taxonomy.js";
import { normalizeRoute } from "./metrics.js";

test("redacts sensitive keys", () => {
  assert.equal(isSensitiveKey("password"), true);
  assert.equal(isSensitiveKey("ciphertext"), true);
  const out = redactForLog({ password: "secret", ok: "x" }) as Record<string, unknown>;
  assert.equal(out.password, "[REDACTED]");
  assert.equal(out.ok, "x");
});

test("redacts bearer tokens in strings", () => {
  const out = redactForLog("Authorization Bearer abc.def.ghi");
  assert.equal(out, "[REDACTED]");
});

test("never leaves plaintext ciphertext field", () => {
  const out = redactForLog({ body: { ciphertext: "AAAA" } }) as {
    body: { ciphertext: string };
  };
  assert.equal(out.body.ciphertext, "[REDACTED]");
});

test("error taxonomy maps auth failures", () => {
  assert.equal(categorizeErrorCode("UNAUTHORIZED"), OpsErrorCategory.AUTHENTICATION_ERROR);
  assert.equal(categorizeErrorCode("RATE_LIMITED"), OpsErrorCategory.RATE_LIMIT_ERROR);
  assert.equal(categorizeErrorCode(undefined, 503), OpsErrorCategory.INTERNAL_ERROR);
});

test("normalizeRoute bounds cardinality", () => {
  assert.equal(
    normalizeRoute("/v1/messages/550e8400-e29b-41d4-a716-446655440000"),
    "/v1/messages/:id",
  );
});
