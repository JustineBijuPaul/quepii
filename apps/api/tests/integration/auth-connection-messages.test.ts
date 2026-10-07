import assert from "node:assert/strict";
import { after, before, test } from "node:test";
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

async function api(path: string, init: RequestInit = {}, token?: string) {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const body = await res.json().catch(() => null);
  return { res, body };
}

function devicePayload(platform: "web" = "web") {
  const identity = generateIdentityKeyPair();
  const signed = generateSignedPreKey(identity.privateKey, 1);
  const otps = generateOneTimePreKeys(5);
  return {
    identity,
    body: {
      platform,
      device_name: "Integration Test",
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

async function registerAndLogin(email: string) {
  const password = "IntegrationTestPass123!";
  await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, display_name: email.split("@")[0] }),
  });
  const device = devicePayload();
  const { res, body } = await api("/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email,
      password,
      device: device.body,
    }),
  });
  assert.equal(res.status, 200, JSON.stringify(body));
  return {
    token: body.session.access_token as string,
    userId: body.user.id as string,
    deviceId: body.device.id as string,
    identity: device.identity,
  };
}

let serverReady = false;

before(async () => {
  try {
    const { res } = await api("/health");
    serverReady = res.ok;
  } catch {
    serverReady = false;
  }
});

test("health endpoint responds", { skip: !serverReady && false }, async () => {
  // Always attempt — fails clearly if infra not up
  const { res, body } = await api("/health");
  if (!res.ok) {
    console.warn("API not running — start with pnpm dev:api after docker compose up");
  }
  assert.equal(body?.status, "ok");
});

test(
  "register → login → invite → redeem → send ciphertext (one-partner)",
  { skip: false },
  async () => {
    const suffix = randomUUID().slice(0, 8);
    const alice = await registerAndLogin(`alice_${suffix}@example.com`);
    const bob = await registerAndLogin(`bob_${suffix}@example.com`);
    const carol = await registerAndLogin(`carol_${suffix}@example.com`);

    const invite = await api(
      "/v1/connection/invite",
      { method: "POST", body: "{}" },
      alice.token,
    );
    assert.equal(invite.res.status, 201, JSON.stringify(invite.body));

    const redeemed = await api(
      "/v1/connection/redeem",
      { method: "POST", body: JSON.stringify({ token: invite.body.token }) },
      bob.token,
    );
    assert.equal(redeemed.res.status, 201, JSON.stringify(redeemed.body));
    assert.equal(redeemed.body.status, "pending_acceptance");
    assert.equal(redeemed.body.creator.id, alice.userId);

    // Cannot create another invite while a request is pending
    const inviteWhilePending = await api(
      "/v1/connection/invite",
      { method: "POST", body: "{}" },
      alice.token,
    );
    assert.equal(inviteWhilePending.res.status, 409);

    const accepted = await api(
      "/v1/connection/accept",
      {
        method: "POST",
        body: JSON.stringify({ invitation_id: invite.body.invitation_id }),
      },
      alice.token,
    );
    assert.equal(accepted.res.status, 201, JSON.stringify(accepted.body));
    assert.equal(accepted.body.partner.id, bob.userId);

    // Concurrent/second partner must fail for Alice
    const invite2 = await api(
      "/v1/connection/invite",
      { method: "POST", body: "{}" },
      alice.token,
    );
    assert.equal(invite2.res.status, 409);

    // Carol cannot connect to Bob who is already connected
    const bobInvite = await api(
      "/v1/connection/invite",
      { method: "POST", body: "{}" },
      bob.token,
    );
    assert.equal(bobInvite.res.status, 409);

    const connection = await api("/v1/connection", {}, alice.token);
    assert.ok(connection.body.conversation_id);

    // Upload prekeys for bob device for completeness
    await api(
      "/v1/crypto/prekeys",
      {
        method: "POST",
        body: JSON.stringify({
          one_time_pre_keys: generateOneTimePreKeys(3).map((o) => ({
            key_id: o.keyId + 100,
            public_key: encodePublicKey(o.publicKey),
          })),
        }),
      },
      bob.token,
    );

    const key = randomBytes(32);
    const sealed = sealPayload(new TextEncoder().encode("private hello"), key);
    const messageId = randomUUID();
    const send = await api(
      "/v1/messages",
      {
        method: "POST",
        headers: { "Idempotency-Key": messageId },
        body: JSON.stringify({
          conversation_id: connection.body.conversation_id,
          message_id: messageId,
          recipient_device_id: bob.deviceId,
          message_type: "text",
          protocol_version: 1,
          ciphertext: Buffer.from(sealed.ciphertext).toString("base64url"),
          protocol_header: Buffer.from(sealed.nonce).toString("base64url"),
        }),
      },
      alice.token,
    );
    assert.equal(send.res.status, 201, JSON.stringify(send.body));

    // Idempotent retry
    const send2 = await api(
      "/v1/messages",
      {
        method: "POST",
        headers: { "Idempotency-Key": messageId },
        body: JSON.stringify({
          conversation_id: connection.body.conversation_id,
          message_id: messageId,
          recipient_device_id: bob.deviceId,
          message_type: "text",
          protocol_version: 1,
          ciphertext: Buffer.from(sealed.ciphertext).toString("base64url"),
        }),
      },
      alice.token,
    );
    assert.equal(send2.res.status, 200);

    // IDOR: Carol cannot sync Alice/Bob conversation
    const idor = await api(
      `/v1/conversations/${connection.body.conversation_id}/messages`,
      {},
      carol.token,
    );
    assert.equal(idor.res.status, 403);

    const sync = await api(
      `/v1/conversations/${connection.body.conversation_id}/messages`,
      {},
      bob.token,
    );
    assert.equal(sync.res.status, 200);
    assert.ok(sync.body.messages.length >= 1);
    assert.equal("plaintext" in sync.body.messages[0], false);
  },
);

after(() => {
  // no-op
});
