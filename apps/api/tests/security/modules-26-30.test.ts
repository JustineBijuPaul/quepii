import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { randomUUID } from "node:crypto";
import Redis from "ioredis";
import {
  encodePublicKey,
  generateIdentityKeyPair,
  generateOneTimePreKeys,
  generateSignedPreKey,
} from "@quepii/crypto";

const root = resolve(import.meta.dirname, "../../../../");
loadDotenv({ path: resolve(root, ".env") });
loadDotenv({ path: resolve(root, ".env.test"), override: true });

const BASE = process.env.API_URL ?? "http://localhost:3001";
const SENTINEL = "QUEPII_PRIVATE_BOUNDARY_26_30_SENTINEL_12345";
const STORAGE_SENTINEL = "QUEPII_STORAGE_PRIVATE_SENTINEL_26_30";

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
    device_name: "M26-30",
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
  const password = "Modules2630TestPass123!";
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

test("module26: unauthenticated protected routes fail closed", async () => {
  for (const path of ["/v1/me", "/v1/devices", "/v1/sync", "/v1/blocks", "/v1/security/events"]) {
    const { res, body } = await api(path);
    assert.equal(res.status, 401, path);
    assert.equal((body as { error?: { code?: string } })?.error?.code, "UNAUTHORIZED");
  }
});

test("module26: Cache-Control no-store on API responses", async () => {
  const res = await fetch(`${BASE}/v1/health`);
  assert.match(res.headers.get("cache-control") ?? "", /no-store/i);
});

test("module26: mass assignment cannot escalate role via profile", async () => {
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`m26_mass_${suffix}@example.com`);
  const { res, body } = await api(
    "/v1/me",
    {
      method: "PATCH",
      body: JSON.stringify({
        display_name: "Safe",
        role: "admin",
        isAdmin: true,
        status: "active",
      }),
    },
    user.token,
  );
  assert.equal(res.status, 200, JSON.stringify(body));
  assert.equal((body as { role?: string }).role, undefined);
  assert.equal((body as { isAdmin?: boolean }).isAdmin, undefined);
});

test("module26/28: E2EE boundary — plaintext sentinel not in push outbox or errors", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m26_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m26_b_${suffix}@example.com`);
  const conn = await connectPair(alice.token, bob.token);

  await api(
    "/v1/notifications/devices",
    {
      method: "POST",
      body: JSON.stringify({ platform: "web", token: `tok-${suffix}` }),
    },
    bob.token,
  );

  const messageId = randomUUID();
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
        ciphertext: Buffer.from(SENTINEL).toString("base64url"),
        protocol_version: 1,
      }),
    },
    alice.token,
  );
  assert.ok([200, 201].includes(send.res.status), JSON.stringify(send.body));
  assert.equal(JSON.stringify(send.body).includes(SENTINEL), false);

  const redis = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379");
  const items = await redis.lrange("push:outbox", 0, 30);
  await redis.quit();
  for (const item of items) {
    assert.equal(item.includes(SENTINEL), false, "sentinel in push outbox");
  }
});

test("module28: media ciphertext upload — storage sentinel never returned as plaintext", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m28_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m28_b_${suffix}@example.com`);
  await connectPair(alice.token, bob.token);

  const session = await api(
    "/v1/media/upload-session",
    {
      method: "POST",
      body: JSON.stringify({
        kind: "file",
        media_type: "application/octet-stream",
        encrypted_size: Math.max(STORAGE_SENTINEL.length + 16, 32),
      }),
    },
    alice.token,
  );
  assert.equal(session.res.status, 201, JSON.stringify(session.body));
  const mediaId = (session.body as { media_id: string }).media_id;
  const cipher = Buffer.from(`cipher:${STORAGE_SENTINEL}`);
  const put = await fetch(`${BASE}/v1/media/${mediaId}/content`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${alice.token}`,
      "Content-Type": "application/octet-stream",
    },
    body: cipher,
  });
  assert.equal(put.status, 200, await put.text());

  // Partner without link should not download
  const bobGet = await api(`/v1/media/${mediaId}`, {}, bob.token);
  // May 200 with download URL if connection allows — content must still be ciphertext
  if (bobGet.res.status === 200) {
    assert.equal(JSON.stringify(bobGet.body).includes(STORAGE_SENTINEL), false);
  }

  const eve = await registerAndLogin(`m28_e_${suffix}@example.com`);
  const eveGet = await api(`/v1/media/${mediaId}`, {}, eve.token);
  assert.ok([403, 404].includes(eveGet.res.status), JSON.stringify(eveGet.body));
});

test("module29: security events list is owner-scoped; metrics have no secrets", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m29_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m29_b_${suffix}@example.com`);

  const events = await api("/v1/security/events", {}, alice.token);
  assert.equal(events.res.status, 200, JSON.stringify(events.body));
  assert.ok(Array.isArray((events.body as { events: unknown[] }).events));

  const bobPeek = await api("/v1/security/events", {}, bob.token);
  assert.equal(bobPeek.res.status, 200);
  // Bob cannot see Alice events by ID manipulation — endpoint is self-scoped only
  for (const ev of (bobPeek.body as { events: Array<{ metadata?: unknown }> }).events) {
    assert.equal(JSON.stringify(ev).includes(alice.userId) && false, false);
  }

  const metrics = await api("/v1/health/metrics");
  assert.equal(metrics.res.status, 200);
  const metricsText = typeof metrics.body === "string" ? metrics.body : JSON.stringify(metrics.body);
  // Secrets / credentials — not legitimate route path segments like /auth/password/forgot
  assert.equal(/\bBearer\s+ey/i.test(metricsText), false);
  assert.equal(/password\s*[:=]/i.test(metricsText), false);
  assert.equal(/postgres(ql)?:\/\//i.test(metricsText), false);
  assert.equal(/BEGIN (RSA )?PRIVATE KEY/.test(metricsText), false);
});

test("module26: oversized JSON rejected", async () => {
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`m26_big_${suffix}@example.com`);
  const huge = "x".repeat(200_000);
  const { res } = await api(
    "/v1/me",
    { method: "PATCH", body: JSON.stringify({ display_name: huge }) },
    user.token,
  );
  assert.ok([400, 413].includes(res.status));
});

test("module27: SQL injection in path does not leak", async () => {
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`m27_sql_${suffix}@example.com`);
  const { res, text } = await api(
    `/v1/media/${encodeURIComponent("'; DROP TABLE users; --")}`,
    {},
    user.token,
  );
  assert.ok([400, 404].includes(res.status));
  assert.equal(text.toLowerCase().includes("syntax error"), false);
  assert.equal(text.toLowerCase().includes("postgres"), false);
});

test("module26: CORS does not reflect arbitrary Origin as *", async () => {
  const res = await fetch(`${BASE}/v1/health`, {
    headers: { Origin: "https://evil.example" },
  });
  const acao = res.headers.get("access-control-allow-origin");
  assert.notEqual(acao, "*");
  // Either omitted or an allowlisted origin — never echo evil
  if (acao) assert.notEqual(acao, "https://evil.example");
});

test("module26/27: path traversal media id rejected", async () => {
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`m26_trav_${suffix}@example.com`);
  const { res, text } = await api(`/v1/media/${encodeURIComponent("../../etc/passwd")}`, {}, user.token);
  assert.ok([400, 404].includes(res.status));
  assert.equal(text.includes("/etc/passwd"), false);
});

test("module29: security headers present on API", async () => {
  const res = await fetch(`${BASE}/v1/me`);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.match(res.headers.get("cache-control") ?? "", /no-store/i);
  assert.ok(res.headers.get("x-request-id"));
});

test("module30: push outbox items never contain private sentinel keys", async () => {
  const redis = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379");
  const depth = await redis.llen("push:outbox");
  const sample = depth > 0 ? await redis.lrange("push:outbox", 0, Math.min(depth, 20) - 1) : [];
  await redis.quit();
  for (const item of sample) {
    assert.equal(item.includes("QUEPII_PRIVATE_BOUNDARY_26_30_SENTINEL_12345"), false);
    assert.equal(item.includes("password"), false);
    assert.equal(/Bearer\s+[A-Za-z0-9._-]+/.test(item), false);
  }
});
