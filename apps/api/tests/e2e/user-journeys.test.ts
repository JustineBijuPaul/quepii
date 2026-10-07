/**
 * Module 86 — automated API E2E journeys (deterministic, synthetic users).
 * Asserts ciphertext transport — never server-side plaintext.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { randomUUID } from "node:crypto";
import {
  encodePublicKey,
  generateIdentityKeyPair,
  generateOneTimePreKeys,
  generateSignedPreKey,
  randomBytes,
  sealPayload,
} from "@quepii/crypto";

const root = resolve(import.meta.dirname, "../../../../");
loadDotenv({ path: resolve(root, ".env") });
loadDotenv({ path: resolve(root, ".env.test"), override: true });

const BASE = process.env.API_URL ?? "http://localhost:3001";
const SENTINEL = "QUEPII_E2E_PRIVATE_SENTINEL_83_87_DO_NOT_LOG";

async function api(path: string, init: RequestInit = {}, token?: string) {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof Uint8Array)) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { res, body, text };
}

function devicePayload(name: string) {
  const identity = generateIdentityKeyPair();
  const signed = generateSignedPreKey(identity.privateKey, 1);
  const otps = generateOneTimePreKeys(5);
  return {
    identity,
    body: {
      platform: "web" as const,
      device_name: name,
      identity_key: {
        algorithm: identity.algorithm,
        public_key: encodePublicKey(identity.publicKey),
      },
      signed_pre_key: {
        key_id: signed.keyId,
        public_key: encodePublicKey(signed.publicKey),
        signature: Buffer.from(signed.signature).toString("base64url"),
      },
      one_time_pre_keys: otps.map((o) => ({
        key_id: o.keyId,
        public_key: encodePublicKey(o.publicKey),
      })),
    },
  };
}

async function registerAndLogin(email: string, deviceName: string) {
  const password = `E2E_Test_Pass_${email.slice(0, 8)}!`;
  const reg = await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, display_name: email.split("@")[0] }),
  });
  assert.ok([200, 201].includes(reg.res.status), JSON.stringify(reg.body));
  const device = devicePayload(deviceName);
  const login = await api("/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password, device: device.body }),
  });
  assert.equal(login.res.status, 200, JSON.stringify(login.body));
  const body = login.body as {
    session: { access_token: string; refresh_token?: string };
    user: { id: string };
    device: { id: string };
  };
  return {
    email,
    password,
    token: body.session.access_token,
    refresh: body.session.refresh_token,
    userId: body.user.id,
    deviceId: body.device.id,
    identity: device.identity,
  };
}

test("e2e health live/ready/deep/metrics", async () => {
  const live = await api("/v1/health/live");
  assert.equal(live.res.status, 200);
  assert.equal((live.body as { status: string }).status, "alive");
  const ready = await api("/v1/health/ready");
  assert.equal(ready.res.status, 200);
  const deep = await api("/v1/health/deep");
  assert.ok([200, 503].includes(deep.res.status));
  const metrics = await api("/v1/health/metrics");
  assert.equal(metrics.res.status, 200);
  assert.equal(metrics.text.includes(SENTINEL), false);
  assert.equal(/password|refresh_token|ciphertext/i.test(metrics.text) && metrics.text.includes(SENTINEL), false);
});

test("e2e auth: wrong password + register + login", async () => {
  const suffix = randomUUID().slice(0, 8);
  const email = `e2e_auth_${suffix}@example.com`;
  const password = "E2E_Auth_Pass_123!";
  await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, display_name: "E2EAuth" }),
  });
  const bad = await api("/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email,
      password: "wrong-password-not-real",
      device: devicePayload("bad").body,
    }),
  });
  assert.ok([401, 403].includes(bad.res.status));
  assert.equal(JSON.stringify(bad.body).includes(password), false);
  const user = await registerAndLogin(`e2e_ok_${suffix}@example.com`, "e2e-ok");
  assert.ok(user.token);
});

test("e2e couple connect + encrypted message + sync (no plaintext on server)", async () => {
  const suffix = randomUUID().slice(0, 8);
  const a = await registerAndLogin(`e2e_a_${suffix}@example.com`, "dev-a");
  const b = await registerAndLogin(`e2e_b_${suffix}@example.com`, "dev-b");
  const c = await registerAndLogin(`e2e_c_${suffix}@example.com`, "dev-c");

  const invite = await api("/v1/connection/invite", { method: "POST", body: "{}" }, a.token);
  assert.equal(invite.res.status, 201, JSON.stringify(invite.body));
  const token = (invite.body as { token: string }).token;

  const redeem = await api(
    "/v1/connection/redeem",
    { method: "POST", body: JSON.stringify({ token }) },
    b.token,
  );
  assert.equal(redeem.res.status, 201, JSON.stringify(redeem.body));
    const accept = await api(
      "/v1/connection/accept",
      {
        method: "POST",
        body: JSON.stringify({
          invitation_id: (invite.body as { invitation_id: string }).invitation_id,
        }),
      },
      a.token,
    );
    assert.equal(accept.res.status, 201, JSON.stringify(accept.body));

  const second = await api(
    "/v1/connection/redeem",
    { method: "POST", body: JSON.stringify({ token }) },
    c.token,
  );
  assert.ok([400, 409, 404].includes(second.res.status));

  const conn = await api("/v1/connection", {}, a.token);
  const conversationId = (conn.body as { conversation_id: string }).conversation_id;
  assert.ok(conversationId);

  const key = randomBytes(32);
  const sealed = sealPayload(new TextEncoder().encode(SENTINEL), key);
  const messageId = randomUUID();
  const send = await api(
    "/v1/messages",
    {
      method: "POST",
      headers: { "Idempotency-Key": messageId },
      body: JSON.stringify({
        conversation_id: conversationId,
        message_id: messageId,
        recipient_device_id: b.deviceId,
        message_type: "text",
        protocol_version: 1,
        ciphertext: Buffer.from(sealed.ciphertext).toString("base64url"),
        protocol_header: Buffer.from(sealed.nonce).toString("base64url"),
      }),
    },
    a.token,
  );
  assert.ok([200, 201].includes(send.res.status), JSON.stringify(send.body));
  assert.equal(JSON.stringify(send.body).includes(SENTINEL), false);

  const sync = await api(`/v1/conversations/${conversationId}/messages`, {}, b.token);
  assert.equal(sync.res.status, 200, JSON.stringify(sync.body));
  assert.equal(sync.text.includes(SENTINEL), false);

  // Unauthorized user cannot sync couple conversation
  const denied = await api(`/v1/conversations/${conversationId}/messages`, {}, c.token);
  assert.ok([401, 403, 404].includes(denied.res.status));
});

test("e2e device revoke blocks further authenticated actions", async () => {
  const suffix = randomUUID().slice(0, 8);
  const u = await registerAndLogin(`e2e_rev_${suffix}@example.com`, "to-revoke");
  const devices = await api("/v1/devices", {}, u.token);
  assert.equal(devices.res.status, 200);
  const revoke = await api(`/v1/devices/${u.deviceId}/revoke`, { method: "POST", body: "{}" }, u.token);
  // Some APIs use DELETE — accept either success or method variance
  if (revoke.res.status === 404) {
    const del = await api(`/v1/devices/${u.deviceId}`, { method: "DELETE" }, u.token);
    assert.ok([200, 204].includes(del.res.status), JSON.stringify(del.body));
  } else {
    assert.ok([200, 204].includes(revoke.res.status), JSON.stringify(revoke.body));
  }
  const after = await api("/v1/me", {}, u.token);
  assert.ok([401, 403].includes(after.res.status));
});
