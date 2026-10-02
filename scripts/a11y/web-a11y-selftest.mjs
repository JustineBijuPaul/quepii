#!/usr/bin/env node
/**
 * Module 96 — static accessibility self-test (no browser).
 * Complements manual VoiceOver/TalkBack; does not replace them.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function read(rel) {
  const p = resolve(root, rel);
  assert.ok(existsSync(p), `missing ${rel}`);
  return readFileSync(p, "utf8");
}

const css = read("packages/ui/src/styles.css");
assert.match(css, /:focus-visible/);
assert.match(css, /prefers-reduced-motion/);
assert.match(css, /qp-skip-link/);

const layout = read("apps/web/src/app/layout.tsx");
assert.match(layout, /qp-skip-link/);
assert.match(layout, /#main|href="#main"/);

const home = read("apps/web/src/app/page.tsx");
assert.match(home, /id=["']main["']/);

const chat = read("apps/web/src/app/chat/page.tsx");
assert.match(chat, /role=["']log["']/);
assert.match(chat, /Compose message/);
assert.match(chat, /role=["']alert["']/);

const ui = read("packages/ui/src/index.tsx");
assert.match(ui, /label/);
assert.match(ui, /minHeight:\s*["']44px["']|minHeight:\s*"44px"/);

const auth = read("apps/web/src/app/auth/page.tsx");
assert.match(auth, /role=["']alert["']|aria-live/);

console.log("A11Y_SELFTEST_OK");
console.log(
  JSON.stringify({
    result: "PASS",
    checks: ["focus-visible", "reduced-motion", "skip-link", "main", "chat-log", "touch-min-44", "auth-alert"],
    manual_required: ["VoiceOver", "TalkBack", "NVDA", "keyboard trap PrivacyShield"],
  }),
);
