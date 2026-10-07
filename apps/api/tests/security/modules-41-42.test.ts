import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { randomUUID, randomBytes } from "node:crypto";
import pg from "pg";
import Redis from "ioredis";
import {
  encodePublicKey,
  generateIdentityKeyPair,
  generateOneTimePreKeys,
  generateSignedPreKey,
  sealPayload,
} from "@quepii/crypto";

const root = resolve(import.meta.dirname, "../../../../");
loadDotenv({ path: resolve(root, ".env") });
loadDotenv({ path: resolve(root, ".env.test"), override: true });

const BASE = process.env.API_URL ?? "http://localhost:3001";
const SENTINEL = "QUEPII_FINAL_AUDIT_PRIVATE_SENTINEL_42_12345";

async function api(path: string, init: RequestInit = {}, token?: string) {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof Uint8Array) && !(init.body instanceof ArrayBuffer)) {
    headers.set("Content-Type", "application/json");
  }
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

function makeKeys() {
  const identity = generateIdentityKeyPair();
  const signed = generateSignedPreKey(identity.privateKey, 1);
  const otps = generateOneTimePreKeys(10, 1);
  return { identity, signed, otps };
}

function deviceBody(keys: ReturnType<typeof makeKeys>) {
  return {
    platform: "web" as const,
    device_name: "M41-42",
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
  const password = "Modules4142TestPass123!";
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
    token: (body as { session: { access_token: string } }).session.access_token,
    userId: (body as { user: { id: string } }).user.id,
    deviceId: (body as { device: { id: string } }).device.id,
  };
}

async function connectPair(aliceToken: string, bobToken: string) {
  const invite = await api("/v1/connection/invite", { method: "POST", body: "{}" }, aliceToken);
  assert.equal(invite.res.status, 201, JSON.stringify(invite.body));
  const redeem = await api(
    "/v1/connection/redeem",
    {
      method: "POST",
      body: JSON.stringify({ token: (invite.body as { token: string }).token }),
    },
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

test("module41: production health/ready smoke surface", async () => {
  const health = await api("/v1/health");
  assert.equal(health.res.status, 200);
  assert.equal((health.body as { status: string }).status, "ok");

  const ready = await api("/v1/ready");
  assert.equal(ready.res.status, 200);
  assert.equal((ready.body as { status: string }).status, "ready");

  const metrics = await api("/v1/health/metrics");
  assert.equal(metrics.res.status, 200);
  // Route labels may include "/password/" path segments; forbid secret-shaped values.
  assert.ok(!/password\s*[:=]/i.test(metrics.text));
  assert.ok(!/private_key\s*[:=]/i.test(metrics.text));
  assert.ok(!/BEGIN (RSA )?PRIVATE KEY/.test(metrics.text));
  assert.ok(!metrics.text.includes(SENTINEL));
});

test("module42: final E2EE sentinel never in API/DB/Redis/metrics/errors", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m42_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m42_b_${suffix}@example.com`);
  const conn = await connectPair(alice.token, bob.token);

  const messageId = randomUUID();
  const key = randomBytes(32);
  const sealed = sealPayload(Buffer.from(SENTINEL, "utf8"), key);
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
        ciphertext: Buffer.from(sealed.ciphertext).toString("base64url"),
        protocol_header: Buffer.from(sealed.nonce).toString("base64url"),
        protocol_version: 1,
      }),
    },
    alice.token,
  );
  assert.ok([200, 201].includes(send.res.status), JSON.stringify(send.body));
  assert.equal(send.text.includes(SENTINEL), false);

  const sync = await api(
    `/v1/conversations/${conn.conversation_id}/sync?limit=50`,
    {},
    bob.token,
  );
  assert.ok(sync.res.status === 200, JSON.stringify(sync.body));
  assert.equal(sync.text.includes(SENTINEL), false);

  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const row = await pool.query(
    `SELECT encode(ciphertext, 'escape') AS c, encode(ciphertext, 'hex') AS h FROM messages WHERE id = $1`,
    [messageId],
  );
  await pool.end();
  const stored = `${row.rows[0]?.c ?? ""}${row.rows[0]?.h ?? ""}`;
  assert.equal(stored.includes(SENTINEL), false, "plaintext sentinel in DB");

  const redis = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379");
  const outbox = await redis.lrange("push:outbox", 0, 50);
  await redis.quit();
  for (const item of outbox) {
    assert.equal(item.includes(SENTINEL), false, "sentinel in push outbox");
  }

  const metrics = await api("/v1/health/metrics");
  assert.equal(JSON.stringify(metrics.body).includes(SENTINEL), false);
});

test("module42: final authorization regression — cross-user / admin / revoke", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m42_auth_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m42_auth_b_${suffix}@example.com`);

  const bobMe = await api("/v1/me", {}, bob.token);
  assert.equal(bobMe.res.status, 200);
  assert.notEqual((bobMe.body as { id: string }).id, alice.userId);

  // Alice cannot revoke Bob's device
  const crossRevoke = await api(
    `/v1/devices/${bob.deviceId}/revoke`,
    { method: "POST", body: "{}" },
    alice.token,
  );
  assert.ok(crossRevoke.res.status === 403 || crossRevoke.res.status === 404, JSON.stringify(crossRevoke.body));

  // User cannot access admin
  const admin = await api("/v1/admin/ops/dashboard", {}, alice.token);
  assert.equal(admin.res.status, 401);

  // Tampered role body ignored
  const patch = await api(
    "/v1/me",
    { method: "PATCH", body: JSON.stringify({ role: "super_admin", display_name: "Alice" }) },
    alice.token,
  );
  assert.ok(patch.res.status === 200 || patch.res.status === 400);
  if (patch.res.status === 200) {
    assert.ok(!JSON.stringify(patch.body).includes("super_admin"));
  }

  // Self-revoke then denied
  const revoke = await api(
    `/v1/devices/${alice.deviceId}/revoke`,
    { method: "POST", body: "{}" },
    alice.token,
  );
  assert.ok([200, 204].includes(revoke.res.status), JSON.stringify(revoke.body));
  const after = await api("/v1/me", {}, alice.token);
  assert.ok(after.res.status === 401 || after.res.status === 403, JSON.stringify(after.body));
});

test("module42: couple invariant — concurrent third-party join denied", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m42_c_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m42_c_b_${suffix}@example.com`);
  const eve = await registerAndLogin(`m42_c_e_${suffix}@example.com`);
  await connectPair(alice.token, bob.token);

  const invite2 = await api("/v1/connection/invite", { method: "POST", body: "{}" }, alice.token);
  if (invite2.res.status === 201) {
    const token = (invite2.body as { token: string }).token;
    const [r1, r2] = await Promise.all([
      api("/v1/connection/redeem", { method: "POST", body: JSON.stringify({ token }) }, eve.token),
      api("/v1/connection/redeem", { method: "POST", body: JSON.stringify({ token }) }, eve.token),
    ]);
    const successes = [r1, r2].filter((r) => r.res.status < 400);
    assert.ok(successes.length === 0, "eve must not join existing couple");
  } else {
    assert.ok(invite2.res.status >= 400, JSON.stringify(invite2.body));
  }
});

test("module42: errors do not leak stack or secrets", async () => {
  const { res, text } = await api("/v1/media/not-a-uuid", {});
  assert.ok(res.status === 401 || res.status === 400);
  assert.ok(!text.includes("at Object."));
  assert.ok(!text.includes("password_hash"));
  assert.ok(!text.includes("JWT_ACCESS_SECRET"));
});
