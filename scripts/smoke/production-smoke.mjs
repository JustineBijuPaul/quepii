#!/usr/bin/env node
/**
 * Safe production/staging smoke test — uses ephemeral accounts only.
 * Does not use real private user content.
 *
 * Usage:
 *   API_URL=https://api.example.com node scripts/smoke/production-smoke.mjs
 *   SMOKE_ALLOW_REGISTER=1 ... (required unless health-only)
 */
import { randomUUID, randomBytes } from "node:crypto";

const BASE = process.env.API_URL ?? "http://localhost:3001";
const ALLOW = process.env.SMOKE_ALLOW_REGISTER === "1";
let failed = 0;

async function check(name, fn) {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${name}: ${err instanceof Error ? err.message : err}`);
  }
}

async function api(path, init = {}, token) {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof Uint8Array)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { res, body, text };
}

await check("health", async () => {
  const { res, body } = await api("/v1/health");
  if (res.status !== 200 || body?.status !== "ok") throw new Error(JSON.stringify(body));
});

await check("ready", async () => {
  const { res, body } = await api("/v1/ready");
  if (res.status !== 200 || body?.status !== "ready") throw new Error(JSON.stringify(body));
});

if (!ALLOW) {
  console.log("SKIP register/auth journey (set SMOKE_ALLOW_REGISTER=1 to enable)");
  process.exit(failed ? 1 : 0);
}

const suffix = randomUUID().slice(0, 8);
const password = `SmokeTestPass_${suffix}!x`;
const emailA = `smoke_a_${suffix}@example.com`;
const emailB = `smoke_b_${suffix}@example.com`;

function deviceStub(name) {
  // Minimal invalid device will fail — smoke expects a running crypto-capable client in full E2E.
  // Here we only validate auth endpoints reject incomplete device payloads safely.
  return {
    platform: "web",
    device_name: name,
    identity_key: { algorithm: "x25519", public_key: randomBytes(32).toString("base64url") },
    signed_pre_key: {
      key_id: 1,
      public_key: randomBytes(32).toString("base64url"),
      signature: randomBytes(64).toString("base64url"),
    },
    one_time_pre_keys: [{ key_id: 1, public_key: randomBytes(32).toString("base64url") }],
  };
}

await check("register_a", async () => {
  const { res, body } = await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: emailA, password, display_name: "SmokeA" }),
  });
  if (![200, 201].includes(res.status)) throw new Error(JSON.stringify(body));
});

await check("register_b", async () => {
  const { res, body } = await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: emailB, password, display_name: "SmokeB" }),
  });
  if (![200, 201].includes(res.status)) throw new Error(JSON.stringify(body));
});

await check("login_rejects_or_accepts_device_bundle", async () => {
  const { res, body } = await api("/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: emailA, password, device: deviceStub("smoke") }),
  });
  // Signature may fail crypto verification — must not 500 or leak internals.
  if (res.status >= 500) throw new Error(`server error ${res.status} ${JSON.stringify(body)}`);
  const msg = JSON.stringify(body);
  if (msg.includes("stack") || msg.includes("password_hash")) {
    throw new Error("sensitive leak in login error");
  }
});

await check("unauth_me_denied", async () => {
  const { res } = await api("/v1/me");
  if (res.status !== 401) throw new Error(`expected 401 got ${res.status}`);
});

await check("admin_unauth_denied", async () => {
  const { res } = await api("/v1/admin/ops/dashboard");
  if (res.status !== 401) throw new Error(`expected 401 got ${res.status}`);
});

console.log(failed ? `SMOKE_FAIL failures=${failed}` : "SMOKE_OK");
process.exit(failed ? 1 : 0);
