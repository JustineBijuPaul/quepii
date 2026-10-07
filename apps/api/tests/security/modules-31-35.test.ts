import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { randomUUID } from "node:crypto";
import Redis from "ioredis";
import pg from "pg";
import {
  encodePublicKey,
  generateIdentityKeyPair,
  generateOneTimePreKeys,
  generateSignedPreKey,
  sealPayload,
} from "@quepii/crypto";
import { randomBytes } from "node:crypto";

const root = resolve(import.meta.dirname, "../../../../");
loadDotenv({ path: resolve(root, ".env") });
loadDotenv({ path: resolve(root, ".env.test"), override: true });

const BASE = process.env.API_URL ?? "http://localhost:3001";
const SENTINEL = "QUEPII_TEST_PRIVATE_SENTINEL_31_35_12345";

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
    device_name: "M31-35",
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
  const password = "Modules3135TestPass123!";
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

test("module31: plaintext sentinel never in API/Redis/DB ciphertext path", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m31_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m31_b_${suffix}@example.com`);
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
  assert.equal(JSON.stringify(send.body).includes(SENTINEL), false);

  const redis = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379");
  const outbox = await redis.lrange("push:outbox", 0, 40);
  await redis.quit();
  for (const item of outbox) {
    assert.equal(item.includes(SENTINEL), false, "sentinel leaked into push outbox");
  }

  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const row = await pool.query(
    `SELECT encode(ciphertext, 'escape') AS c, encode(ciphertext, 'hex') AS h FROM messages WHERE id = $1`,
    [messageId],
  );
  await pool.end();
  const stored = `${row.rows[0]?.c ?? ""}${row.rows[0]?.h ?? ""}`;
  assert.equal(stored.includes(SENTINEL), false, "plaintext sentinel in DB ciphertext encoding");

  const metrics = await api("/v1/health/metrics");
  assert.equal(JSON.stringify(metrics.body).includes(SENTINEL), false);
});

test("module32: ready endpoint and resource limits are enforced", async () => {
  const ready = await api("/v1/ready");
  assert.equal(ready.res.status, 200);
  assert.equal((ready.body as { status: string }).status, "ready");

  const metrics = await api("/v1/health/metrics");
  assert.equal(metrics.res.status, 200);
  const body = metrics.body as {
    uptime_seconds: number;
    ws_local_connections: number;
    push_outbox_depth: number;
    node_memory_rss: number;
  };
  assert.ok(typeof body.uptime_seconds === "number");
  assert.ok(typeof body.ws_local_connections === "number");
  assert.ok(typeof body.push_outbox_depth === "number");
  assert.ok(body.node_memory_rss > 0);
});

test("module32: sync pagination bound rejects absurd limit gracefully", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m32_sync_${suffix}@example.com`);
  const bob = await registerAndLogin(`m32_syncb_${suffix}@example.com`);
  const conn = await connectPair(alice.token, bob.token);
  const { res, body } = await api(
    `/v1/conversations/${conn.conversation_id}/sync?limit=100000000`,
    {},
    alice.token,
  );
  // Either clamped or validation error — must not 500
  assert.ok([200, 400].includes(res.status), JSON.stringify(body));
  if (res.status === 200) {
    const items = (body as { items: unknown[] }).items;
    assert.ok(items.length <= 100);
  }
});

test("module31: revoked device cannot sync after revoke", async () => {
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`m31_rev_${suffix}@example.com`);
  const revoke = await api(
    `/v1/devices/${user.deviceId}/revoke`,
    { method: "POST", body: "{}" },
    user.token,
  );
  assert.equal(revoke.res.status, 200, JSON.stringify(revoke.body));
  const sync = await api("/v1/sync", {}, user.token);
  assert.ok([401, 403].includes(sync.res.status), JSON.stringify(sync.body));
});
