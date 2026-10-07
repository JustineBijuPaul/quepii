/**
 * Module 98–100 — cross-cutting production regression (API).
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
const SENTINEL = "QUEPII_FINAL_REGRESSION_PRIVATE_SENTINEL_100_12345";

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

async function registerAndLogin(email: string, name: string) {
  const password = `FinalGate_${email.slice(0, 8)}!x`;
  await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, display_name: name }),
  });
  const device = devicePayload(name);
  const login = await api("/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password, device: device.body }),
  });
  assert.equal(login.res.status, 200, JSON.stringify(login.body));
  const body = login.body as {
    session: { access_token: string };
    user: { id: string };
    device: { id: string };
  };
  return {
    token: body.session.access_token,
    userId: body.user.id,
    deviceId: body.device.id,
    identity: device.identity,
    password,
  };
}

test("100 couple isolation: C cannot sync A-B conversation", async () => {
  const suffix = randomUUID().slice(0, 8);
  const a = await registerAndLogin(`final_a_${suffix}@example.com`, "A");
  const b = await registerAndLogin(`final_b_${suffix}@example.com`, "B");
  const c = await registerAndLogin(`final_c_${suffix}@example.com`, "C");

  const invite = await api("/v1/connection/invite", { method: "POST", body: "{}" }, a.token);
  assert.equal(invite.res.status, 201);
  const token = (invite.body as { token: string }).token;
  const redeem = await api(
    "/v1/connection/redeem",
    { method: "POST", body: JSON.stringify({ token }) },
    b.token,
  );
  assert.equal(redeem.res.status, 201);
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

  const conn = await api("/v1/connection", {}, a.token);
  const conversationId = (conn.body as { conversation_id: string }).conversation_id;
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
  assert.ok([200, 201].includes(send.res.status));
  assert.equal(send.text.includes(SENTINEL), false);

  const idor = await api(`/v1/conversations/${conversationId}/messages`, {}, c.token);
  assert.ok([401, 403, 404].includes(idor.res.status));
  assert.equal(idor.text.includes(SENTINEL), false);

  const metrics = await api("/v1/health/metrics");
  assert.equal(metrics.text.includes(SENTINEL), false);
});

test("100 unauthenticated protected routes fail closed", async () => {
  for (const path of ["/v1/me", "/v1/devices", "/v1/connection", "/v1/blocks"]) {
    const { res, body } = await api(path);
    assert.equal(res.status, 401, path);
    assert.ok((body as { error?: { code?: string } })?.error?.code, path);
  }
});
