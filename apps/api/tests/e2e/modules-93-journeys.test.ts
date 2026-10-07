/**
 * Module 93 — end-to-end user journey validation (API-level, synthetic users).
 * Cross-device Android/iOS/WebRTC media: NOT VERIFIED here.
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
const SENTINEL = "QUEPII_M93_PRIVATE_SENTINEL_DO_NOT_LOG";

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
  const password = `M93_Pass_${email.slice(0, 10)}!x`;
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
    session: { access_token: string; refresh_token: string };
    user: { id: string };
    device: { id: string };
  };
  return { email, password, ...body.session, userId: body.user.id, deviceId: body.device.id, identity: device.identity };
}

function assertNoLeak(text: string, secrets: string[]) {
  for (const s of secrets) {
    if (s.length >= 8) assert.equal(text.includes(s), false, "secret leak");
  }
  assert.equal(text.includes(SENTINEL), false);
  assert.equal(/BEGIN PRIVATE KEY|stack|SELECT \*|password_hash/i.test(text), false);
}

test("93 registration invalid + duplicate", async () => {
  const suffix = randomUUID().slice(0, 8);
  const email = `m93_dup_${suffix}@example.com`;
  const password = "M93_Valid_Password!!";
  const bad = await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: "not-an-email", password: "short" }),
  });
  assert.ok([400, 422].includes(bad.res.status));
  assert.ok((bad.body as { error?: { code?: string } })?.error?.code);
  assertNoLeak(bad.text, [password]);

  const ok = await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, display_name: "Dup" }),
  });
  assert.ok([200, 201].includes(ok.res.status));
  const dup = await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, display_name: "Dup2" }),
  });
  assert.ok([409, 400].includes(dup.res.status));
});

test("93 password forgot does not leak account existence; reset rejects bad token", async () => {
  const forgot = await api("/v1/auth/password/forgot", {
    method: "POST",
    body: JSON.stringify({ email: `missing_${randomUUID().slice(0, 8)}@example.com` }),
  });
  assert.ok([200, 202, 204].includes(forgot.res.status) || forgot.res.status === 200);
  assertNoLeak(forgot.text, []);
  const reset = await api("/v1/auth/password/reset", {
    method: "POST",
    body: JSON.stringify({
      token: "definitely-not-a-real-reset-token-xxxx",
      new_password: "M93_New_Password!!",
    }),
  });
  assert.ok([400, 401, 404, 422].includes(reset.res.status));
  assert.ok((reset.body as { error?: { code?: string } })?.error?.code);
});

test("93 invite cancel + expired/malformed redeem + logout", async () => {
  const suffix = randomUUID().slice(0, 8);
  const a = await registerAndLogin(`m93_a_${suffix}@example.com`, "a1");
  const b = await registerAndLogin(`m93_b_${suffix}@example.com`, "b1");

  const invite = await api("/v1/connection/invite", { method: "POST", body: "{}" }, a.access_token);
  assert.equal(invite.res.status, 201);
  const token = (invite.body as { token: string }).token;

  const cancel = await api("/v1/connection/invite/cancel", { method: "POST", body: "{}" }, a.access_token);
  assert.ok([200, 204].includes(cancel.res.status), JSON.stringify(cancel.body));

  const redeemCancelled = await api(
    "/v1/connection/redeem",
    { method: "POST", body: JSON.stringify({ token }) },
    b.access_token,
  );
  assert.ok([400, 404, 409, 410].includes(redeemCancelled.res.status));

  const malformed = await api(
    "/v1/connection/redeem",
    { method: "POST", body: JSON.stringify({ token: "%%%not-valid%%%" }) },
    b.access_token,
  );
  assert.ok([400, 404, 422].includes(malformed.res.status));

  const logout = await api("/v1/auth/logout", { method: "POST", body: "{}" }, a.access_token);
  assert.ok([200, 204].includes(logout.res.status));
  const me = await api("/v1/me", {}, a.access_token);
  assert.ok([401, 403].includes(me.res.status));
});

test("93 media upload-session + message idempotency (ciphertext only)", async () => {
  const suffix = randomUUID().slice(0, 8);
  const a = await registerAndLogin(`m93_m_a_${suffix}@example.com`, "ma");
  const b = await registerAndLogin(`m93_m_b_${suffix}@example.com`, "mb");
  const invite = await api("/v1/connection/invite", { method: "POST", body: "{}" }, a.access_token);
  const token = (invite.body as { token: string }).token;
  const redeem = await api(
    "/v1/connection/redeem",
    { method: "POST", body: JSON.stringify({ token }) },
    b.access_token,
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
      a.access_token,
    );
    assert.equal(accept.res.status, 201, JSON.stringify(accept.body));

  const conn = await api("/v1/connection", {}, a.access_token);
  const conversationId = (conn.body as { conversation_id: string }).conversation_id;

  const session = await api(
    "/v1/media/upload-session",
    {
      method: "POST",
      body: JSON.stringify({
        kind: "image",
        media_type: "image/jpeg",
        encrypted_size: 128,
        ciphertext_hash: encodePublicKey(randomBytes(32)),
        encryption_version: 1,
      }),
    },
    a.access_token,
  );
  assert.ok([200, 201].includes(session.res.status), JSON.stringify(session.body));
  assertNoLeak(session.text, [SENTINEL]);

  const key = randomBytes(32);
  const sealed = sealPayload(new TextEncoder().encode(SENTINEL), key);
  const messageId = randomUUID();
  const payload = {
    conversation_id: conversationId,
    message_id: messageId,
    recipient_device_id: b.deviceId,
    message_type: "text",
    protocol_version: 1,
    ciphertext: Buffer.from(sealed.ciphertext).toString("base64url"),
    protocol_header: Buffer.from(sealed.nonce).toString("base64url"),
  };
  const send1 = await api(
    "/v1/messages",
    { method: "POST", headers: { "Idempotency-Key": messageId }, body: JSON.stringify(payload) },
    a.access_token,
  );
  assert.ok([200, 201].includes(send1.res.status), JSON.stringify(send1.body));
  const send2 = await api(
    "/v1/messages",
    { method: "POST", headers: { "Idempotency-Key": messageId }, body: JSON.stringify(payload) },
    a.access_token,
  );
  assert.ok([200, 201].includes(send2.res.status));
  assertNoLeak(send1.text + send2.text, [SENTINEL, a.password]);

  const list = await api(`/v1/conversations/${conversationId}/messages`, {}, b.access_token);
  assert.equal(list.res.status, 200);
  const messages = (list.body as { messages?: unknown[] }).messages ?? [];
  const ids = messages.map((m) => (m as { message_id: string }).message_id);
  assert.equal(ids.filter((id) => id === messageId).length, 1);
});

test("93 refresh + device list contract fields", async () => {
  const suffix = randomUUID().slice(0, 8);
  const u = await registerAndLogin(`m93_ref_${suffix}@example.com`, "ref");
  const refreshed = await api("/v1/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refresh_token: u.refresh_token }),
  });
  assert.equal(refreshed.res.status, 200, JSON.stringify(refreshed.body));
  const tokens = refreshed.body as { access_token?: string; refresh_token?: string };
  assert.ok(tokens.access_token);
  assertNoLeak(refreshed.text, [u.password]);

  const devices = await api("/v1/devices", {}, tokens.access_token);
  assert.equal(devices.res.status, 200);
  const list = (devices.body as { devices?: unknown[] }).devices ?? [];
  assert.ok(Array.isArray(list));
  if (list[0]) {
    const d = list[0] as Record<string, unknown>;
    assert.ok("id" in d);
    assert.equal("private_key" in d, false);
  }
});
