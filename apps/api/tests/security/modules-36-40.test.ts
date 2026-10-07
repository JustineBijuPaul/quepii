import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { randomUUID, randomBytes } from "node:crypto";
import argon2 from "argon2";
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
const SENTINEL = "QUEPII_SECURITY_VALIDATION_PRIVATE_SENTINEL_36_40_12345";
const ADMIN_PASSWORD = "Modules3640AdminPass!!";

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

function errCode(body: unknown): string | undefined {
  return (body as { error?: { code?: string } })?.error?.code;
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
    device_name: "M36-40",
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
  const password = "Modules3640UserPass123!";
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

async function withDb<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
    await pool.end();
  }
}

async function ensureAdminTables() {
  await withDb(async (c) => {
    const r = await c.query(
      `SELECT to_regclass('public.admin_accounts') AS t`,
    );
    assert.ok(r.rows[0]?.t, "admin_accounts missing — run pnpm db:migrate");
  });
}

async function insertAdmin(role: string, email: string) {
  const id = randomUUID();
  const passwordHash = await argon2.hash(ADMIN_PASSWORD, { type: argon2.argon2id });
  await withDb(async (c) => {
    await c.query(
      `INSERT INTO admin_accounts (id, email, email_normalized, password_hash, role, mfa_required)
       VALUES ($1,$2,$3,$4,$5,true)
       ON CONFLICT (email_normalized) DO UPDATE
         SET password_hash = EXCLUDED.password_hash, role = EXCLUDED.role, status = 'active'
       RETURNING id`,
      [id, email, email.toLowerCase(), passwordHash, role],
    );
  });
  return { email, password: ADMIN_PASSWORD };
}

async function adminLogin(email: string, password = ADMIN_PASSWORD) {
  const { res, body } = await api("/v1/admin/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, JSON.stringify(body));
  return body as { access_token: string; admin_id: string; role: string };
}

async function adminStepUp(token: string, password = ADMIN_PASSWORD) {
  const { res, body } = await api(
    "/v1/admin/auth/step-up",
    { method: "POST", body: JSON.stringify({ password }) },
    token,
  );
  assert.equal(res.status, 200, JSON.stringify(body));
}

test("module36: normal user cannot access admin endpoints", async () => {
  await ensureAdminTables();
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`m36_user_${suffix}@example.com`);
  const paths = [
    ["/v1/admin/ops/dashboard", "GET"],
    ["/v1/admin/security/events", "GET"],
    ["/v1/admin/audit/events", "GET"],
    ["/v1/admin/feature-flags", "GET"],
  ] as const;
  for (const [path, method] of paths) {
    const { res, body } = await api(path, { method }, user.token);
    assert.equal(res.status, 401, `${path}: ${JSON.stringify(body)}`);
    assert.equal(errCode(body), "UNAUTHORIZED");
  }
});

test("module36: support_admin cannot mutate accounts or devices", async () => {
  await ensureAdminTables();
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`m36_tgt_${suffix}@example.com`);
  await insertAdmin("support_admin", `support_${suffix}@quepii.admin`);
  const admin = await adminLogin(`support_${suffix}@quepii.admin`);
  await adminStepUp(admin.access_token);

  const suspend = await api(
    `/v1/admin/accounts/${user.userId}/suspend`,
    { method: "POST", body: "{}" },
    admin.access_token,
  );
  assert.equal(suspend.res.status, 403, JSON.stringify(suspend.body));
  assert.equal(errCode(suspend.body), "ADMIN_FORBIDDEN");

  const revoke = await api(
    `/v1/admin/devices/${user.deviceId}/revoke`,
    { method: "POST", body: "{}" },
    admin.access_token,
  );
  assert.equal(revoke.res.status, 403, JSON.stringify(revoke.body));
  assert.equal(errCode(revoke.body), "ADMIN_FORBIDDEN");
});

test("module36: read_only_admin cannot mutate; step-up required for security_admin writes", async () => {
  await ensureAdminTables();
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`m36_ro_${suffix}@example.com`);

  await insertAdmin("read_only_admin", `ro_${suffix}@quepii.admin`);
  const ro = await adminLogin(`ro_${suffix}@quepii.admin`);
  const roDash = await api("/v1/admin/ops/dashboard", { method: "GET" }, ro.access_token);
  assert.equal(roDash.res.status, 200, JSON.stringify(roDash.body));
  const roMut = await api(
    `/v1/admin/accounts/${user.userId}/suspend`,
    { method: "POST", body: "{}" },
    ro.access_token,
  );
  assert.equal(roMut.res.status, 403);
  assert.equal(errCode(roMut.body), "ADMIN_FORBIDDEN");

  await insertAdmin("security_admin", `sec_${suffix}@quepii.admin`);
  const sec = await adminLogin(`sec_${suffix}@quepii.admin`);
  const noStep = await api(
    `/v1/admin/accounts/${user.userId}/suspend`,
    { method: "POST", body: "{}" },
    sec.access_token,
  );
  assert.equal(noStep.res.status, 403, JSON.stringify(noStep.body));
  assert.equal(errCode(noStep.body), "ADMIN_STEP_UP_REQUIRED");

  await adminStepUp(sec.access_token);
  const withStep = await api(
    `/v1/admin/accounts/${user.userId}/suspend`,
    { method: "POST", body: "{}" },
    sec.access_token,
  );
  assert.equal(withStep.res.status, 200, JSON.stringify(withStep.body));

  // Restore for cleanliness
  const restore = await api(
    `/v1/admin/accounts/${user.userId}/restore`,
    { method: "POST", body: "{}" },
    sec.access_token,
  );
  assert.equal(restore.res.status, 200, JSON.stringify(restore.body));
});

test("module36: revoked admin session cannot access ops", async () => {
  await ensureAdminTables();
  const suffix = randomUUID().slice(0, 8);
  await insertAdmin("operations_admin", `ops_${suffix}@quepii.admin`);
  const admin = await adminLogin(`ops_${suffix}@quepii.admin`);
  await api("/v1/admin/auth/logout", { method: "POST", body: "{}" }, admin.access_token);
  const dash = await api("/v1/admin/ops/dashboard", { method: "GET" }, admin.access_token);
  assert.equal(dash.res.status, 401, JSON.stringify(dash.body));
});

test("module36: device revoke is audited and rejects user token afterward", async () => {
  await ensureAdminTables();
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`m36_dev_${suffix}@example.com`);
  await insertAdmin("security_admin", `secdev_${suffix}@quepii.admin`);
  const admin = await adminLogin(`secdev_${suffix}@quepii.admin`);
  await adminStepUp(admin.access_token);

  const revoke = await api(
    `/v1/admin/devices/${user.deviceId}/revoke`,
    { method: "POST", body: "{}" },
    admin.access_token,
  );
  assert.equal(revoke.res.status, 200, JSON.stringify(revoke.body));

  const me = await api("/v1/me", { method: "GET" }, user.token);
  assert.ok(me.res.status === 401 || me.res.status === 403, JSON.stringify(me.body));

  const audit = await api("/v1/admin/audit/events?limit=20", { method: "GET" }, admin.access_token);
  assert.equal(audit.res.status, 200, JSON.stringify(audit.body));
  const events = (audit.body as { events: Array<{ action: string; resource_id: string }> }).events;
  assert.ok(events.some((e) => e.action === "admin.device.revoke" && e.resource_id === user.deviceId));
});

test("module36: maintenance mode blocks user API but allows admin + health", async () => {
  await ensureAdminTables();
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`m36_maint_${suffix}@example.com`);
  await insertAdmin("operations_admin", `maint_${suffix}@quepii.admin`);
  const admin = await adminLogin(`maint_${suffix}@quepii.admin`);
  await adminStepUp(admin.access_token);

  const on = await api(
    "/v1/admin/maintenance",
    {
      method: "POST",
      body: JSON.stringify({ enabled: true, message: "Scheduled maintenance" }),
    },
    admin.access_token,
  );
  assert.equal(on.res.status, 200, JSON.stringify(on.body));

  try {
    const blocked = await api("/v1/me", { method: "GET" }, user.token);
    assert.equal(blocked.res.status, 503, JSON.stringify(blocked.body));
    assert.equal(errCode(blocked.body), "MAINTENANCE_MODE");

    const health = await api("/v1/health", { method: "GET" });
    assert.ok(health.res.status < 500);

    const dash = await api("/v1/admin/ops/dashboard", { method: "GET" }, admin.access_token);
    assert.equal(dash.res.status, 200, JSON.stringify(dash.body));
  } finally {
    await api(
      "/v1/admin/maintenance",
      {
        method: "POST",
        body: JSON.stringify({ enabled: false, message: "Quepii is undergoing maintenance." }),
      },
      admin.access_token,
    );
  }
});

test("module40: E2EE sentinel never appears in DB/Redis/admin surfaces", async () => {
  await ensureAdminTables();
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m40_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m40_b_${suffix}@example.com`);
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
  assert.ok(!send.text.includes(SENTINEL));

  await withDb(async (c) => {
    const msgs = await c.query(
      `SELECT encode(ciphertext, 'escape') AS c, encode(ciphertext, 'hex') AS h
       FROM messages WHERE id = $1`,
      [messageId],
    );
    const stored = `${msgs.rows[0]?.c ?? ""}${msgs.rows[0]?.h ?? ""}`;
    assert.ok(!stored.includes(SENTINEL), "plaintext sentinel leaked into messages table");
  });

  const redis = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379");
  try {
    const outbox = await redis.lrange("push:outbox", 0, 40);
    for (const item of outbox) {
      assert.ok(!item.includes(SENTINEL), "sentinel leaked into push outbox");
    }
  } finally {
    redis.disconnect();
  }

  await insertAdmin("support_admin", `sup40_${suffix}@quepii.admin`);
  const admin = await adminLogin(`sup40_${suffix}@quepii.admin`);
  const acct = await api(`/v1/admin/accounts/${alice.userId}`, { method: "GET" }, admin.access_token);
  assert.equal(acct.res.status, 200, JSON.stringify(acct.body));
  assert.ok(!acct.text.includes(SENTINEL));
  assert.ok(!("messages" in (acct.body as object)));
  assert.ok(!("ciphertext" in (acct.body as object)));
});

test("module40: user JWT cannot forge admin role via account endpoints", async () => {
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`m40_forge_${suffix}@example.com`);
  const forge = await api(
    "/v1/me",
    {
      method: "PATCH",
      body: JSON.stringify({ role: "super_admin", display_name: "Nope" }),
    },
    user.token,
  );
  // Mass-assignment must not elevate; either ignore or validation error — never grant admin.
  assert.ok(forge.res.status === 200 || forge.res.status === 400, JSON.stringify(forge.body));
  if (forge.res.status === 200) {
    const body = forge.body as { user?: { role?: string }; role?: string };
    assert.ok(body.user?.role !== "super_admin" && body.role !== "super_admin");
  }
  const adminTry = await api("/v1/admin/ops/dashboard", { method: "GET" }, user.token);
  assert.equal(adminTry.res.status, 401);
});

test("module40: couple isolation — third party cannot redeem into active pair", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m40_c_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m40_c_b_${suffix}@example.com`);
  const eve = await registerAndLogin(`m40_c_e_${suffix}@example.com`);
  await connectPair(alice.token, bob.token);

  const invite = await api("/v1/connection/invite", { method: "POST", body: "{}" }, alice.token);
  // Alice already connected — invite should fail or redeem by eve must fail
  if (invite.res.status === 201) {
    const token = (invite.body as { token: string }).token;
    const redeem = await api(
      "/v1/connection/redeem",
      { method: "POST", body: JSON.stringify({ token }) },
      eve.token,
    );
    assert.ok(redeem.res.status >= 400, JSON.stringify(redeem.body));
  } else {
    assert.ok(invite.res.status >= 400, JSON.stringify(invite.body));
  }
});
