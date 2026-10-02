#!/usr/bin/env node
/**
 * Module 83 — synthetic alert self-test (local/CI).
 * Validates alert catalog structure + privacy constraints.
 * Does not page production on-call.
 */
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const yamlPath = resolve(root, "infrastructure/observability/alerts.yml");
const text = readFileSync(yamlPath, "utf8");

const forbidden = [
  /password\s*[:=]/i,
  /BEGIN PRIVATE KEY/,
  /Authorization:\s*Bearer/i,
  /refresh_token\s*[:=]/i,
];
for (const re of forbidden) {
  assert.equal(re.test(text), false, `alert catalog must not contain sensitive pattern ${re}`);
}

assert.match(text, /api_unavailable/);
assert.match(text, /backup_failure/);
assert.match(text, /secret_retrieval_failure/);
assert.match(text, /dedupe_window_minutes/);
assert.match(text, /recovery_notification:\s*true/);
assert.match(text, /runbook:/);

const dash = readFileSync(
  resolve(root, "infrastructure/observability/dashboards/system-overview.json"),
  "utf8",
);
assert.match(dash, /privacy-safe/);
assert.equal(/message_body|plaintext_message/i.test(dash), false);

console.log("ALERT_SELFTEST_OK");
console.log(
  JSON.stringify({
    catalog: "infrastructure/observability/alerts.yml",
    critical_alerts_present: true,
    sensitive_data_absent: true,
    recovery_notification: true,
    result: "PASS",
  }),
);
