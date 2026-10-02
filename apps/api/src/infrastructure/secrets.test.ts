import assert from "node:assert/strict";
import { test } from "node:test";
import { applySecretBundle, redactSecretKey, secretsProviderMode } from "./secrets.js";

test("secretsProviderMode defaults to env", () => {
  assert.equal(secretsProviderMode({}), "env");
  assert.equal(secretsProviderMode({ SECRETS_PROVIDER: "oci-vault" }), "oci-vault");
});

test("applySecretBundle refuses E2EE private key names", () => {
  assert.throws(
    () => applySecretBundle({ identity_private_key: "nope" }, {}),
    /forbidden/i,
  );
});

test("applySecretBundle injects allowed keys without exposing via return", () => {
  const env: NodeJS.ProcessEnv = {};
  const keys = applySecretBundle({ JWT_ACCESS_SECRET: "x".repeat(48), DATABASE_URL: "postgresql://x" }, env);
  assert.deepEqual(keys.sort(), ["DATABASE_URL", "JWT_ACCESS_SECRET"]);
  assert.equal(env.JWT_ACCESS_SECRET?.length, 48);
});

test("redactSecretKey never echoes values", () => {
  assert.match(redactSecretKey("JWT_ACCESS_SECRET"), /REDACTED/);
  assert.equal(redactSecretKey("JWT_ACCESS_SECRET").includes("supersecret"), false);
});
