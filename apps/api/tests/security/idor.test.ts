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
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const body = await res.json().catch(() => null);
  return { res, body };
}

async function login(email: string) {
  const password = "SecurityTestPass123!";
  await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  const identity = generateIdentityKeyPair();
  const signed = generateSignedPreKey(identity.privateKey, 1);
  const { body } = await api("/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email,
      password,
      device: {
        platform: "web",
        identity_key: {
          algorithm: identity.algorithm,
          public_key: encodePublicKey(identity.publicKey),
        },
        signed_pre_key: {
          key_id: signed.keyId,
          public_key: encodePublicKey(signed.publicKey),
          signature: Buffer.from(signed.signature).toString("base64url"),
        },
      },
    }),
  });
  return body;
}

test("revoked refresh token cannot mint access tokens", async () => {
  const suffix = randomUUID().slice(0, 8);
  const session = await login(`revoke_${suffix}@example.com`);
  assert.ok(session?.session?.refresh_token);

  await api("/v1/auth/logout", { method: "POST", body: "{}" }, session.session.access_token);

  const refresh = await api("/v1/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refresh_token: session.session.refresh_token }),
  });
  assert.equal(refresh.res.status, 401);
});

test("unauthenticated access to /v1/me fails closed", async () => {
  const { res } = await api("/v1/me");
  assert.equal(res.status, 401);
});

test("invite token brute-force returns uniform invalid responses", async () => {
  const suffix = randomUUID().slice(0, 8);
  const user = await login(`invite_${suffix}@example.com`);
  const { res, body } = await api(
    "/v1/connection/redeem",
    { method: "POST", body: JSON.stringify({ token: "a".repeat(40) }) },
    user.session.access_token,
  );
  assert.equal(res.status, 400);
  assert.equal(body.error.code, "INVITE_INVALID");
});
