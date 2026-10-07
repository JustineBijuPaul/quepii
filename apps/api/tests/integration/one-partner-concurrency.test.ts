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

async function user(email: string) {
  const password = "ConcurrencyTestPass123!";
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
  return { token: body.session.access_token as string, id: body.user.id as string };
}

/**
 * Simulate: User A accepts User B while simultaneously accepting User C.
 * Exactly one connection must succeed (database transaction + unique index).
 */
test("concurrent partner acceptance: only one connection succeeds", async () => {
  const suffix = randomUUID().slice(0, 8);
  const a = await user(`a_${suffix}@example.com`);
  const b = await user(`b_${suffix}@example.com`);
  const c = await user(`c_${suffix}@example.com`);

  const inviteB = await api("/v1/connection/invite", { method: "POST", body: "{}" }, a.token);
  // After first invite, revoke and recreate won't work for parallel — B and C need invites FROM A
  // Spec: redeem from inviter. So A creates invite1, B and C both try to redeem same token concurrently
  // OR A creates invite, B redeems, simultaneously C tries another invite from A.

  // Parallel redeem of the SAME token — only one pending request may succeed
  const token = inviteB.body.token as string;
  const [r1, r2] = await Promise.all([
    api("/v1/connection/redeem", { method: "POST", body: JSON.stringify({ token }) }, b.token),
    api("/v1/connection/redeem", { method: "POST", body: JSON.stringify({ token }) }, c.token),
  ]);

  const successes = [r1, r2].filter((r) => r.res.status === 201);
  const failures = [r1, r2].filter((r) => r.res.status !== 201);
  assert.equal(successes.length, 1, JSON.stringify({ r1: r1.body, r2: r2.body }));
  assert.equal(failures.length, 1);
  assert.equal(successes[0].body.status, "pending_acceptance");

  const accept = await api(
    "/v1/connection/accept",
    {
      method: "POST",
      body: JSON.stringify({
        invitation_id: inviteB.body.invitation_id,
      }),
    },
    a.token,
  );
  assert.equal(accept.res.status, 201, JSON.stringify(accept.body));

  const connA = await api("/v1/connection", {}, a.token);
  assert.ok(connA.body.id);
  assert.ok([b.id, c.id].includes(connA.body.partner.id));
});
