import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { randomUUID } from "node:crypto";
import { encodePublicKey, generateIdentityKeyPair, generateSignedPreKey } from "@quepii/crypto";

const root = resolve(import.meta.dirname, "../../../../");
loadDotenv({ path: resolve(root, ".env") });

const BASE = process.env.API_URL ?? "http://localhost:3001";

async function api(path: string, init: RequestInit = {}, token?: string) {
  const headers = new Headers(init.headers);
  if (init.body !== undefined) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const body = await res.json().catch(() => null);
  return { res, body };
}

function devicePayload(identity = generateIdentityKeyPair(), deviceId?: string) {
  const signed = generateSignedPreKey(identity.privateKey, 1);
  return {
    device_id: deviceId,
    platform: "web" as const,
    identity_key: {
      algorithm: identity.algorithm,
      public_key: encodePublicKey(identity.publicKey),
    },
    signed_pre_key: {
      key_id: signed.keyId,
      public_key: encodePublicKey(signed.publicKey),
      signature: Buffer.from(signed.signature).toString("base64url"),
    },
  };
}

async function registerAndLogin(email: string, password = "SecurityTestPass123!") {
  await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, display_name: "Tester" }),
  });
  const identity = generateIdentityKeyPair();
  const { res, body } = await api("/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email,
      password,
      device: devicePayload(identity),
    }),
  });
  assert.equal(res.status, 200, JSON.stringify(body));
  return { ...body, identity };
}

test("login cannot attach another user's device by identity key", async () => {
  const suffix = randomUUID().slice(0, 8);
  const victim = await registerAndLogin(`victim_${suffix}@example.com`);
  const attackerEmail = `attacker_${suffix}@example.com`;
  await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: attackerEmail, password: "SecurityTestPass123!" }),
  });

  // Reuse victim device identity public key / id
  const hijack = await api("/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: attackerEmail,
      password: "SecurityTestPass123!",
      device: {
        device_id: victim.device.id,
        platform: "web",
        identity_key: {
          algorithm: "x25519",
          public_key: victim.device
            ? // We don't get public key back; regenerate won't match. Use victim identity from login payload.
              encodePublicKey(victim.identity.publicKey)
            : "",
        },
        signed_pre_key: devicePayload(victim.identity).signed_pre_key,
      },
    }),
  });
  assert.equal(hijack.res.status, 403);
  assert.equal(hijack.body.error.code, "FORBIDDEN");
});

test("refresh token reuse revokes session", async () => {
  const suffix = randomUUID().slice(0, 8);
  const session = await registerAndLogin(`reuse_${suffix}@example.com`);
  const first = await api("/v1/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refresh_token: session.session.refresh_token }),
  });
  assert.equal(first.res.status, 200);
  assert.ok(first.body.refresh_token);

  const replay = await api("/v1/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refresh_token: session.session.refresh_token }),
  });
  assert.equal(replay.res.status, 401);
});

test("mass assignment cannot set status or email_verified via PATCH /v1/me", async () => {
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`mass_${suffix}@example.com`);
  const { res, body } = await api(
    "/v1/me",
    {
      method: "PATCH",
      body: JSON.stringify({
        display_name: "Safe Name",
        status: "deleted",
        email_verified_at: new Date().toISOString(),
        role: "admin",
      }),
    },
    user.session.access_token,
  );
  assert.equal(res.status, 200);
  assert.equal(body.display_name, "Safe Name");
  assert.equal(body.email_verified, false);
  assert.equal(body.status, undefined);
  assert.equal(body.role, undefined);
});

test("user A cannot read user B profile via /v1/me", async () => {
  const suffix = randomUUID().slice(0, 8);
  const a = await registerAndLogin(`a_${suffix}@example.com`);
  const b = await registerAndLogin(`b_${suffix}@example.com`);
  const { res, body } = await api("/v1/me", {}, a.session.access_token);
  assert.equal(res.status, 200);
  assert.equal(body.id, a.user.id);
  assert.notEqual(body.id, b.user.id);
});

test("email verification confirm works in test env", async () => {
  const suffix = randomUUID().slice(0, 8);
  const email = `verify_${suffix}@example.com`;
  const password = "SecurityTestPass123!";
  await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  const req = await api("/v1/auth/verify/request", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
  assert.equal(req.res.status, 200);
  assert.equal(req.body.sent, true);
  assert.ok(req.body.debug_code, "test env should return debug_code");

  const confirm = await api("/v1/auth/verify/confirm", {
    method: "POST",
    body: JSON.stringify({ email, code: req.body.debug_code }),
  });
  assert.equal(confirm.res.status, 200);
  assert.equal(confirm.body.verified, true);

  const login = await api("/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password, device: devicePayload() }),
  });
  assert.equal(login.res.status, 200);
  const me = await api("/v1/me", {}, login.body.session.access_token);
  assert.equal(me.body.email_verified, true);
});

test("password change revokes sessions", async () => {
  const suffix = randomUUID().slice(0, 8);
  const email = `pw_${suffix}@example.com`;
  const password = "SecurityTestPass123!";
  const user = await registerAndLogin(email, password);
  const change = await api(
    "/v1/auth/password/change",
    {
      method: "POST",
      body: JSON.stringify({
        current_password: password,
        new_password: "NewSecurityPass456!",
      }),
    },
    user.session.access_token,
  );
  assert.equal(change.res.status, 200);
  assert.equal(change.body.sessions_revoked, true);

  const me = await api("/v1/me", {}, user.session.access_token);
  assert.equal(me.res.status, 401);
});

test("security and notification settings are readable/writable for owner", async () => {
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`settings_${suffix}@example.com`);
  const sec = await api(
    "/v1/security/settings",
    {
      method: "PATCH",
      body: JSON.stringify({ app_lock_enabled: true }),
    },
    user.session.access_token,
  );
  assert.equal(sec.res.status, 200);
  assert.equal(sec.body.app_lock_enabled, true);

  const notif = await api(
    "/v1/notification/preferences",
    {
      method: "PATCH",
      body: JSON.stringify({ show_preview: false, push_enabled: false }),
    },
    user.session.access_token,
  );
  assert.equal(notif.res.status, 200);
  assert.equal(notif.body.show_preview, false);
});

test("account deletion revokes access immediately", async () => {
  const suffix = randomUUID().slice(0, 8);
  const user = await registerAndLogin(`del_${suffix}@example.com`);
  const del = await api("/v1/me", { method: "DELETE" }, user.session.access_token);
  assert.equal(del.res.status, 200);
  assert.equal(del.body.deletion_started, true);

  const me = await api("/v1/me", {}, user.session.access_token);
  assert.ok(me.res.status === 401 || me.res.status === 403);
});
