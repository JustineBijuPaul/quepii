import assert from "node:assert/strict";
import { test } from "node:test";
import { isBlockedHostname, parseSocialLink } from "./links.js";
import { parseSafeDeepLink } from "./deep-links.js";

test("parses Instagram / Threads / X URLs", () => {
  assert.equal(parseSocialLink("https://www.instagram.com/p/abc").ok, true);
  assert.equal((parseSocialLink("https://threads.net/@u") as { provider: string }).provider, "threads");
  assert.equal((parseSocialLink("https://x.com/foo") as { provider: string }).provider, "x");
  assert.equal((parseSocialLink("twitter.com/foo") as { provider: string }).provider, "twitter");
});

test("rejects dangerous schemes and XSS", () => {
  assert.equal(parseSocialLink("javascript:alert(1)").ok, false);
  assert.equal(parseSocialLink("data:text/html,<script>").ok, false);
  assert.equal(parseSocialLink("file:///etc/passwd").ok, false);
});

test("rejects private / localhost hosts", () => {
  assert.equal(parseSocialLink("http://127.0.0.1/").ok, false);
  assert.equal(parseSocialLink("http://localhost/admin").ok, false);
  assert.equal(parseSocialLink("http://192.168.1.1/").ok, false);
  assert.equal(parseSocialLink("http://10.0.0.5/").ok, false);
  assert.equal(parseSocialLink("http://169.254.169.254/latest/meta-data").ok, false);
  assert.equal(isBlockedHostname("::1"), true);
});

test("rejects oversized and credentialed URLs", () => {
  assert.equal(parseSocialLink("https://example.com/" + "a".repeat(3000)).ok, false);
  assert.equal(parseSocialLink("https://user:pass@example.com/").ok, false);
});

test("deep link allowlist", () => {
  assert.equal(parseSafeDeepLink("https://attacker.example/connect").ok, false);
  assert.equal(parseSafeDeepLink("quepii://connect?token=abc").ok, true);
  const reset = parseSafeDeepLink("https://quepii.app/auth/reset?token=abcdEFGH1234567890_-");
  assert.equal(reset.ok, true);
  if (reset.ok) assert.equal(reset.kind, "password_reset");
});
