/**
 * Modules 68–72 security / integration tests.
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
} from "@quepii/crypto";
import Redis from "ioredis";

const root = resolve(import.meta.dirname, "../../../../");
loadDotenv({ path: resolve(root, ".env") });
loadDotenv({ path: resolve(root, ".env.test"), override: true });

const BASE = process.env.API_URL ?? "http://localhost:3001";

async function clearPasswordResetRateLimits() {
  const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6380");
  try {
    const keys = await redis.keys("rl:pwreset:*");
    if (keys.length) await redis.del(...keys);
  } finally {
    redis.disconnect();
  }
}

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
    device_name: "M68-72 Test",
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

async function registerAndLogin(email: string, password = "Modules6872TestPass123!") {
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
    refresh: body.session.refresh_token as string,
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
}

test("module68: unauthenticated TURN credentials rejected", async () => {
  const turn = await api("/v1/calls/turn-credentials");
  assert.equal(turn.res.status, 401);
});

test("module68: TURN credentials require active couple; never leak secret names", async () => {
  const suffix = randomUUID().slice(0, 8);
  const solo = await registerAndLogin(`m68_solo_${suffix}@example.com`);
  const denied = await api("/v1/calls/turn-credentials", {}, solo.token);
  assert.equal(denied.res.status, 403);

  const alice = await registerAndLogin(`m68_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m68_b_${suffix}@example.com`);
  await connectPair(alice.token, bob.token);

  const turn = await api("/v1/calls/turn-credentials", {}, alice.token);
  assert.equal(turn.res.status, 200, JSON.stringify(turn.body));
  assert.ok(Array.isArray(turn.body.servers));
  const body = JSON.stringify(turn.body);
  assert.ok(!body.includes("TURN_CREDENTIAL"));
  assert.ok(!body.includes("static-auth-secret"));
  if (turn.body.turn_enabled && turn.body.credential_mode === "hmac") {
    const turnServer = (turn.body.servers as Array<{ username?: string; credential?: string }>).find(
      (s) => typeof s.username === "string",
    );
    assert.ok(turnServer?.username?.includes(":"));
    assert.ok(typeof turnServer?.credential === "string");
  }

  const metrics = await api("/v1/health/metrics");
  assert.equal(metrics.res.status, 200);
  assert.ok(metrics.body.turn);
});

test("module72: password forgot anti-enumeration + reset revokes sessions", async () => {
  await clearPasswordResetRateLimits();
  const suffix = randomUUID().slice(0, 8);
  const email = `m72_${suffix}@example.com`;
  const password = "Modules6872TestPass123!";
  const user = await registerAndLogin(email, password);

  const missing = await api("/v1/auth/password/forgot", {
    method: "POST",
    body: JSON.stringify({ email: `missing_${suffix}@example.com` }),
  });
  assert.equal(missing.res.status, 200);
  assert.equal(missing.body.sent, true);
  assert.ok(String(missing.body.message).toLowerCase().includes("if an account"));

  const existing = await api("/v1/auth/password/forgot", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
  assert.equal(existing.res.status, 200);
  assert.equal(existing.body.sent, true);
  assert.equal(existing.body.message, missing.body.message);
  assert.ok(existing.body.debug_token, "non-production should return debug_token");

  const bad = await api("/v1/auth/password/reset", {
    method: "POST",
    body: JSON.stringify({
      token: "not-a-real-token-value-pad-pad-pad-pad",
      new_password: "AnotherSecurePass789!",
    }),
  });
  assert.equal(bad.res.status, 400);

  const reset = await api("/v1/auth/password/reset", {
    method: "POST",
    body: JSON.stringify({
      token: existing.body.debug_token,
      new_password: "AnotherSecurePass789!",
    }),
  });
  assert.equal(reset.res.status, 200, JSON.stringify(reset.body));
  assert.equal(reset.body.password_changed, true);
  assert.equal(reset.body.sessions_revoked, true);
  assert.ok(String(reset.body.e2ee_note).toLowerCase().includes("e2ee"));

  const oldSession = await api("/v1/me", {}, user.token);
  assert.equal(oldSession.res.status, 401);

  const replay = await api("/v1/auth/password/reset", {
    method: "POST",
    body: JSON.stringify({
      token: existing.body.debug_token,
      new_password: "ThirdSecurePass0001!",
    }),
  });
  assert.equal(replay.res.status, 400);

  const keys = makeKeys();
  const login = await api("/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email,
      password: "AnotherSecurePass789!",
      device: deviceBody(keys),
    }),
  });
  assert.equal(login.res.status, 200, JSON.stringify(login.body));
});

test("module72: weak password rejected on reset", async () => {
  await clearPasswordResetRateLimits();
  const suffix = randomUUID().slice(0, 8);
  const email = `m72_weak_${suffix}@example.com`;
  await registerAndLogin(email);
  const forgot = await api("/v1/auth/password/forgot", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
  assert.ok(forgot.body.debug_token);
  const weak = await api("/v1/auth/password/reset", {
    method: "POST",
    body: JSON.stringify({
      token: forgot.body.debug_token,
      new_password: "short",
    }),
  });
  assert.equal(weak.res.status, 400);
});
