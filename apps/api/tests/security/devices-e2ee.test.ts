import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { randomUUID } from "node:crypto";
import {
  MemorySessionStore,
  X3DHSessionProtocol,
  encodePublicKey,
  generateIdentityKeyPair,
  generateOneTimePreKeys,
  generateSignedPreKey,
  type DeviceCryptoStore,
  type LocalPreKeyMaterial,
} from "@quepii/crypto";

const root = resolve(import.meta.dirname, "../../../../");
loadDotenv({ path: resolve(root, ".env") });
loadDotenv({ path: resolve(root, ".env.test"), override: true });

const BASE = process.env.API_URL ?? "http://localhost:3001";
const SENTINEL = "QUEPII_PLAINTEXT_SENTINEL_12345";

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
    device_name: "E2EE Test Device",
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
  const password = "DeviceE2eeTestPass123!";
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

function deviceStore(keys: ReturnType<typeof makeKeys>): DeviceCryptoStore {
  const prekeys: LocalPreKeyMaterial = {
    signedPreKey: keys.signed,
    oneTimePreKeys: new Map(keys.otps.map((o) => [o.keyId, o])),
  };
  return {
    async getIdentity() {
      return keys.identity;
    },
    async getLocalPreKeys() {
      return prekeys;
    },
    async consumeOneTimePreKey(keyId: number) {
      prekeys.oneTimePreKeys.delete(keyId);
    },
  };
}

test("device revoke invalidates refresh and message send", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`dev_alice_${suffix}@example.com`);
  const bob = await registerAndLogin(`dev_bob_${suffix}@example.com`);

  const invite = await api("/v1/connection/invite", { method: "POST", body: "{}" }, alice.token);
  assert.equal(invite.res.status, 201, JSON.stringify(invite.body));
  const redeem = await api(
    "/v1/connection/redeem",
    { method: "POST", body: JSON.stringify({ token: invite.body.token }) },
    bob.token,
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
      alice.token,
    );
    assert.equal(accept.res.status, 201, JSON.stringify(accept.body));

  // Register a second device for Alice then revoke it
  const keys2 = makeKeys();
  const login2 = await api("/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: `dev_alice_${suffix}@example.com`,
      password: "DeviceE2eeTestPass123!",
      device: deviceBody(keys2),
    }),
  });
  assert.equal(login2.res.status, 200, JSON.stringify(login2.body));
  const device2Id = login2.body.device.id as string;
  const device2Token = login2.body.session.access_token as string;
  const device2Refresh = login2.body.session.refresh_token as string;

  const revoke = await api(
    `/v1/devices/${device2Id}/revoke`,
    { method: "POST", body: "{}" },
    alice.token,
  );
  assert.equal(revoke.res.status, 200, JSON.stringify(revoke.body));

  const refresh = await api("/v1/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refresh_token: device2Refresh }),
  });
  // Revoke clears sessions first → 401; device status alone → 403 DEVICE_REVOKED.
  assert.ok([401, 403].includes(refresh.res.status), JSON.stringify(refresh.body));
  if (refresh.res.status === 403) {
    assert.equal(refresh.body.error.code, "DEVICE_REVOKED");
  }

  const send = await api(
    "/v1/messages",
    {
      method: "POST",
      body: JSON.stringify({
        conversation_id: accept.body.conversation_id,
        message_id: randomUUID(),
        recipient_device_id: bob.deviceId,
        message_type: "text",
        ciphertext: Buffer.from("deadbeef").toString("base64url"),
        protocol_header: Buffer.from("00").toString("base64url"),
      }),
    },
    device2Token,
  );
  assert.ok(send.res.status === 403 || send.res.status === 401);
});

test("E2EE X3DH send/receive + no plaintext in API/DB path", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`e2ee_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`e2ee_b_${suffix}@example.com`);

  const invite = await api("/v1/connection/invite", { method: "POST", body: "{}" }, alice.token);
  const redeem = await api(
    "/v1/connection/redeem",
    { method: "POST", body: JSON.stringify({ token: invite.body.token }) },
    bob.token,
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
      alice.token,
    );
    assert.equal(accept.res.status, 201, JSON.stringify(accept.body));

  const partnerDevices = await api("/v1/connection/devices", {}, alice.token);
  assert.equal(partnerDevices.res.status, 200, JSON.stringify(partnerDevices.body));
  assert.ok(partnerDevices.body.devices.some((d: { id: string }) => d.id === bob.deviceId));

  const bundleRes = await api(`/v1/crypto/prekeys/${bob.deviceId}`, {}, alice.token);
  assert.equal(bundleRes.res.status, 200, JSON.stringify(bundleRes.body));
  const bundle = bundleRes.body;

  const aliceProto = new X3DHSessionProtocol(
    new MemorySessionStore(),
    deviceStore(alice.keys),
  );
  await aliceProto.processPreKeyBundle({
    deviceId: bob.deviceId,
    identityKey: Buffer.from(bundle.identity_key, "base64url"),
    identityAlgorithm: bundle.identity_algorithm,
    signedPreKey: {
      keyId: bundle.signed_pre_key.id,
      publicKey: Buffer.from(bundle.signed_pre_key.public_key, "base64url"),
      signature: Buffer.from(bundle.signed_pre_key.signature, "base64url"),
    },
    oneTimePreKey: bundle.one_time_pre_key
      ? {
          keyId: bundle.one_time_pre_key.id,
          publicKey: Buffer.from(bundle.one_time_pre_key.public_key, "base64url"),
        }
      : undefined,
  });

  const sealed = await aliceProto.encrypt(
    bob.deviceId,
    new TextEncoder().encode(SENTINEL),
  );
  const messageId = randomUUID();
  const ciphertextB64 = Buffer.from(sealed.ciphertext).toString("base64url");
  const headerB64 = Buffer.from(sealed.protocolHeader).toString("base64url");

  assert.equal(ciphertextB64.includes(SENTINEL), false);
  assert.equal(headerB64.includes(SENTINEL), false);

  const send = await api(
    "/v1/messages",
    {
      method: "POST",
      headers: { "Idempotency-Key": messageId },
      body: JSON.stringify({
        conversation_id: accept.body.conversation_id,
        message_id: messageId,
        recipient_device_id: bob.deviceId,
        message_type: "text",
        protocol_version: 1,
        ciphertext: ciphertextB64,
        protocol_header: headerB64,
      }),
    },
    alice.token,
  );
  assert.equal(send.res.status, 201, JSON.stringify(send.body));
  assert.equal(JSON.stringify(send.body).includes(SENTINEL), false);

  // Conversation IDOR
  const carol = await registerAndLogin(`e2ee_c_${suffix}@example.com`);
  const idor = await api(
    `/v1/conversations/${accept.body.conversation_id}/messages`,
    {},
    carol.token,
  );
  assert.equal(idor.res.status, 403);

  const sync = await api(
    `/v1/conversations/${accept.body.conversation_id}/messages`,
    {},
    bob.token,
  );
  assert.equal(sync.res.status, 200);
  assert.equal(JSON.stringify(sync.body).includes(SENTINEL), false);
  const msg = sync.body.messages.find((m: { message_id: string }) => m.message_id === messageId);
  assert.ok(msg);
  assert.equal("plaintext" in msg, false);

  const bobProto = new X3DHSessionProtocol(new MemorySessionStore(), deviceStore(bob.keys));
  const plain = await bobProto.decrypt(
    alice.deviceId,
    Buffer.from(msg.ciphertext, "base64url"),
    Buffer.from(msg.protocol_header, "base64url"),
  );
  assert.equal(new TextDecoder().decode(plain), SENTINEL);

  // Tamper rejection
  const tampered = Buffer.from(msg.ciphertext, "base64url");
  tampered[0] ^= 0x5a;
  await assert.rejects(
    () =>
      bobProto.decrypt(
        alice.deviceId,
        tampered,
        Buffer.from(msg.protocol_header, "base64url"),
      ),
    /CRYPTO_VERIFICATION_FAILED|authentication/,
  );

  // Replay rejection
  await assert.rejects(
    () =>
      bobProto.decrypt(
        alice.deviceId,
        Buffer.from(msg.ciphertext, "base64url"),
        Buffer.from(msg.protocol_header, "base64url"),
      ),
    /replayed/,
  );

  // Key substitution: prekey with wrong signature rejected client-side
  const attacker = makeKeys();
  await assert.rejects(
    () =>
      aliceProto.processPreKeyBundle({
        deviceId: bob.deviceId,
        identityKey: bob.keys.identity.publicKey,
        signedPreKey: {
          keyId: attacker.signed.keyId,
          publicKey: attacker.signed.publicKey,
          signature: attacker.signed.signature,
        },
      }),
    /signed prekey signature invalid/,
  );
});

test("invite token is single-use and disconnect clears active partner", async () => {
  // Reuse accounts from a fresh pair to avoid auth rate-limit flakiness under parallel suites.
  const suffix = randomUUID().slice(0, 8);
  const a = await registerAndLogin(`conn_a_${suffix}@example.com`);
  const b = await registerAndLogin(`conn_b_${suffix}@example.com`);

  const invite = await api("/v1/connection/invite", { method: "POST", body: "{}" }, a.token);
  assert.equal(invite.res.status, 201, JSON.stringify(invite.body));
  const token = invite.body.token as string;
  const first = await api(
    "/v1/connection/redeem",
    { method: "POST", body: JSON.stringify({ token }) },
    b.token,
  );
  assert.equal(first.res.status, 201, JSON.stringify(first.body));
  assert.equal(first.body.status, "pending_acceptance");
  // Same requester re-checking is idempotent; a third party cannot steal the invite.
  const reuse = await api(
    "/v1/connection/redeem",
    { method: "POST", body: JSON.stringify({ token }) },
    b.token,
  );
  assert.equal(reuse.res.status, 201);
  const c = await registerAndLogin(`conn_c_${suffix}@example.com`);
  const stolen = await api(
    "/v1/connection/redeem",
    { method: "POST", body: JSON.stringify({ token }) },
    c.token,
  );
  assert.equal(stolen.res.status, 400);

  const accept = await api(
    "/v1/connection/accept",
    {
      method: "POST",
      body: JSON.stringify({ invitation_id: invite.body.invitation_id }),
    },
    a.token,
  );
  assert.equal(accept.res.status, 201, JSON.stringify(accept.body));

  const disc = await api("/v1/connection/disconnect", { method: "POST", body: "{}" }, a.token);
  assert.equal(disc.res.status, 200, JSON.stringify(disc.body));

  const after = await api("/v1/connection", {}, a.token);
  assert.ok(after.body.connection === null || !("id" in after.body));
});
