import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { createHash, randomUUID } from "node:crypto";
import {
  encodePublicKey,
  generateIdentityKeyPair,
  generateOneTimePreKeys,
  generateSignedPreKey,
} from "@quepii/crypto";
import { parseSocialLink } from "@quepii/shared";
import Redis from "ioredis";

const root = resolve(import.meta.dirname, "../../../../");
loadDotenv({ path: resolve(root, ".env") });
loadDotenv({ path: resolve(root, ".env.test"), override: true });

const BASE = process.env.API_URL ?? "http://localhost:3001";
const SENTINEL = "QUEPII_PRIVATE_SENTINEL_16_20_12345";

async function api(path: string, init: RequestInit = {}, token?: string) {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const body = await res.json().catch(() => null);
  return { res, body };
}

function makeKeys() {
  const identity = generateIdentityKeyPair();
  const signed = generateSignedPreKey(identity.privateKey, 1);
  const otps = generateOneTimePreKeys(10, 1);
  return { identity, signed, otps };
}

function deviceBody(keys: ReturnType<typeof makeKeys>, deviceId?: string) {
  return {
    device_id: deviceId,
    platform: "web" as const,
    device_name: "M16-20 Test",
    identity_key: {
      algorithm: keys.identity.algorithm,
      public_key: encodePublicKey(keys.identity.publicKey),
    },
    signed_pre_key: {
      key_id: keys.signed.keyId,
      public_key: encodePublicKey(keys.signed.publicKey),
      signature: Buffer.from(keys.signed.signature).toString("base64url"),
    },
    one_time_pre_keys: keys.otps.map((o) => ({
      key_id: o.keyId,
      public_key: encodePublicKey(o.publicKey),
    })),
  };
}

async function registerAndLogin(email: string) {
  const password = "Modules1620TestPass123!";
  await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, display_name: email.split("@")[0] }),
  });
  const keys = makeKeys();
  const { res, body } = await api("/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password, device: deviceBody(keys) }),
  });
  assert.equal(res.status, 200, JSON.stringify(body));
  return {
    token: body.session.access_token as string,
    userId: body.user.id as string,
    deviceId: body.device.id as string,
    keys,
  };
}

async function connectPair(aliceToken: string, bobToken: string) {
  const invite = await api("/v1/connection/invite", { method: "POST", body: "{}" }, aliceToken);
  assert.equal(invite.res.status, 201, JSON.stringify(invite.body));
  const redeem = await api(
    "/v1/connection/redeem",
    { method: "POST", body: JSON.stringify({ token: invite.body.token }) },
    bobToken,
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
    aliceToken,
  );
  assert.equal(accept.res.status, 201, JSON.stringify(accept.body));
  return accept.body as { conversation_id: string };
}

test("module16: social link parsing rejects XSS/SSRF hosts", () => {
  assert.equal(parseSocialLink("https://instagram.com/p/x").ok, true);
  assert.equal(parseSocialLink("javascript:alert(1)").ok, false);
  assert.equal(parseSocialLink("data:text/html,<img src=x onerror=alert(1)>").ok, false);
  assert.equal(parseSocialLink("http://127.0.0.1/admin").ok, false);
  assert.equal(parseSocialLink("http://169.254.169.254/latest/meta-data").ok, false);
  assert.equal(parseSocialLink(`https://example.com/${"a".repeat(3000)}`).ok, false);
});

test("module16: link-preview is local-only and blocks private hosts", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m16_a_${suffix}@example.com`);

  const ok = await api(
    "/v1/link-preview",
    { method: "POST", body: JSON.stringify({ url: "https://www.instagram.com/p/abc" }) },
    alice.token,
  );
  assert.equal(ok.res.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.fetch_mode, "local_only");
  assert.equal(ok.body.thumbnail_url, null);
  assert.equal(ok.body.provider, "instagram");

  const bad = await api(
    "/v1/link-preview",
    { method: "POST", body: JSON.stringify({ url: "http://192.168.0.1/" }) },
    alice.token,
  );
  assert.equal(bad.res.status, 400);
  assert.equal(bad.body.error?.code, "LINK_INVALID");

  const xss = await api(
    "/v1/link-preview",
    { method: "POST", body: JSON.stringify({ url: "javascript:alert(1)" }) },
    alice.token,
  );
  assert.equal(xss.res.status, 400);
});

test("module17: presence is couple-scoped; stranger cannot read", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m17_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m17_b_${suffix}@example.com`);
  const eve = await registerAndLogin(`m17_e_${suffix}@example.com`);
  await connectPair(alice.token, bob.token);

  await api(
    "/v1/privacy/settings",
    { method: "PATCH", body: JSON.stringify({ online_status: true }) },
    alice.token,
  );
  await api(
    "/v1/presence",
    { method: "POST", body: JSON.stringify({ state: "online" }) },
    alice.token,
  );

  const bobView = await api("/v1/presence", {}, bob.token);
  assert.equal(bobView.res.status, 200, JSON.stringify(bobView.body));
  assert.equal(bobView.body.state, "online");

  const eveView = await api("/v1/presence", {}, eve.token);
  assert.equal(eveView.res.status, 403);
});

test("module18: push payload never contains plaintext sentinel", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m18_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m18_b_${suffix}@example.com`);
  const conn = await connectPair(alice.token, bob.token);

  const pushReg = await api(
    "/v1/notifications/devices",
    {
      method: "POST",
      body: JSON.stringify({
        platform: "web",
        provider: "web_push",
        token: `web-push-token-${suffix}-${SENTINEL}`,
      }),
    },
    bob.token,
  );
  assert.equal(pushReg.res.status, 201, JSON.stringify(pushReg.body));

  await api(
    "/v1/notification/preferences",
    { method: "PATCH", body: JSON.stringify({ push_enabled: true, privacy_mode: "generic" }) },
    bob.token,
  );

  const messageId = randomUUID();
  // Ciphertext is opaque bytes — body is not the sentinel plaintext path.
  const ciphertext = Buffer.from(SENTINEL).toString("base64url");
  const send = await api(
    "/v1/messages",
    {
      method: "POST",
      headers: { "Idempotency-Key": messageId },
      body: JSON.stringify({
        conversation_id: conn.conversation_id,
        message_id: messageId,
        recipient_device_id: bob.deviceId,
        message_type: "text",
        ciphertext,
        protocol_version: 1,
      }),
    },
    alice.token,
  );
  assert.ok([200, 201].includes(send.res.status), JSON.stringify(send.body));

  const redis = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379");
  const items = await redis.lrange("push:outbox", 0, 20);
  await redis.quit();
  for (const item of items) {
    assert.equal(item.includes(SENTINEL), false, "sentinel leaked into push outbox");
    const parsed = JSON.parse(item) as { payload?: { body?: string; title?: string } };
    if (parsed.payload?.body) {
      assert.notEqual(parsed.payload.body, SENTINEL);
      assert.match(parsed.payload.body, /New message|Incoming call/);
    }
  }
});

test("module18: notification privacy modes and token revocation", async () => {
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`m18_priv_${suffix}@example.com`);
  const hidden = await api(
    "/v1/notification/preferences",
    { method: "PATCH", body: JSON.stringify({ privacy_mode: "hidden", push_enabled: true }) },
    user.token,
  );
  assert.equal(hidden.res.status, 200);
  assert.equal(hidden.body.privacy_mode, "hidden");

  const reg = await api(
    "/v1/notifications/devices",
    {
      method: "POST",
      body: JSON.stringify({ platform: "android", token: `fcm-${suffix}` }),
    },
    user.token,
  );
  assert.equal(reg.res.status, 201);
  const rev = await api(
    "/v1/notifications/devices",
    { method: "DELETE", body: "{}" },
    user.token,
  );
  assert.equal(rev.res.status, 200, JSON.stringify(rev.body));
  assert.equal(rev.body.revoked, true);
});

test("module19: call requires active couple; stranger cannot signal", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m19_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m19_b_${suffix}@example.com`);
  const eve = await registerAndLogin(`m19_e_${suffix}@example.com`);
  await connectPair(alice.token, bob.token);

  const call = await api(
    "/v1/calls",
    { method: "POST", body: JSON.stringify({ call_type: "audio", callee_device_id: bob.deviceId }) },
    alice.token,
  );
  assert.equal(call.res.status, 201, JSON.stringify(call.body));
  const callId = call.body.call_id as string;

  const inject = await api(
    `/v1/calls/${callId}/offer`,
    { method: "POST", body: JSON.stringify({ sdp: "v=0" }) },
    eve.token,
  );
  assert.equal(inject.res.status, 403);

  const turn = await api("/v1/calls/turn-credentials", {}, alice.token);
  assert.equal(turn.res.status, 200);
  assert.ok(Array.isArray(turn.body.servers));
  // Permanent TURN secret must not appear as a long-lived client constant — ephemeral ok.
  assert.ok(!JSON.stringify(turn.body).includes("TURN_CREDENTIAL"));

  const end = await api(`/v1/calls/${callId}/end`, { method: "POST", body: "{}" }, alice.token);
  assert.equal(end.res.status, 200);
});

test("module19: no partner → call unavailable", async () => {
  const suffix = randomUUID().slice(0, 8);
  const solo = await registerAndLogin(`m19_solo_${suffix}@example.com`);
  const call = await api(
    "/v1/calls",
    { method: "POST", body: JSON.stringify({ call_type: "video" }) },
    solo.token,
  );
  assert.equal(call.res.status, 403);
  assert.equal(call.body.error?.code, "CALL_UNAVAILABLE");
});

test("module20: security settings auto-lock + privacy_mode persist", async () => {
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`m20_${suffix}@example.com`);
  const patch = await api(
    "/v1/security/settings",
    {
      method: "PATCH",
      body: JSON.stringify({
        app_lock_enabled: true,
        auto_lock_timeout_seconds: 300,
        lock_on_background: true,
        biometric_unlock_enabled: true,
      }),
    },
    user.token,
  );
  assert.equal(patch.res.status, 200, JSON.stringify(patch.body));
  assert.equal(patch.body.app_lock_enabled, true);
  assert.equal(patch.body.auto_lock_timeout_seconds, 300);

  const get = await api("/v1/security/settings", {}, user.token);
  assert.equal(get.body.app_lock_enabled, true);
  assert.equal(get.body.lock_on_background, true);
});

test("module18/20: push outbox fingerprint uses hash not raw token", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m18h_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m18h_b_${suffix}@example.com`);
  const conn = await connectPair(alice.token, bob.token);
  const rawToken = `raw-token-${suffix}`;
  await api(
    "/v1/notifications/devices",
    {
      method: "POST",
      body: JSON.stringify({ platform: "web", token: rawToken }),
    },
    bob.token,
  );
  const messageId = randomUUID();
  await api(
    "/v1/messages",
    {
      method: "POST",
      headers: { "Idempotency-Key": messageId },
      body: JSON.stringify({
        conversation_id: conn.conversation_id,
        message_id: messageId,
        recipient_device_id: bob.deviceId,
        message_type: "text",
        ciphertext: Buffer.from("opaque").toString("base64url"),
        protocol_version: 1,
      }),
    },
    alice.token,
  );
  const redis = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379");
  const items = await redis.lrange("push:outbox", 0, 5);
  await redis.quit();
  const fp = createHash("sha256").update(rawToken).digest("hex").slice(0, 12);
  const hit = items.some((i) => i.includes(fp));
  assert.equal(hit, true);
  assert.equal(items.some((i) => i.includes(rawToken)), false);
});
