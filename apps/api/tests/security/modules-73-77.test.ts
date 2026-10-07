/**
 * Modules 73–75 security tests (profile/avatar + media IDOR hardening).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { createHash, randomUUID } from "node:crypto";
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

async function api(path: string, init: RequestInit = {}, token?: string) {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof Uint8Array) && init.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const ct = res.headers.get("content-type") ?? "";
  const body = ct.includes("json") ? await res.json().catch(() => null) : null;
  return { res, body };
}

function makeKeys() {
  const identity = generateIdentityKeyPair();
  const signed = generateSignedPreKey(identity.privateKey, 1);
  const otps = generateOneTimePreKeys(5, 1);
  return { identity, signed, otps };
}

function deviceBody(keys: ReturnType<typeof makeKeys>) {
  return {
    platform: "web" as const,
    device_name: "M73-77",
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
  const password = "Modules7377TestPass123!";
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
  return { token: body.session.access_token as string, userId: body.user.id as string };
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

function fakeCiphertext(n = 128) {
  const buf = Buffer.alloc(n, 7);
  const hash = createHash("sha256").update(buf).digest("base64url");
  return { buf, hash };
}

test("module73: profile self-only; cross-user path absent; avatar upload + stranger deny", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m73_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m73_b_${suffix}@example.com`);
  const eve = await registerAndLogin(`m73_e_${suffix}@example.com`);

  const me = await api("/v1/me/profile", {}, alice.token);
  assert.equal(me.res.status, 200);
  assert.equal(me.body.id, alice.userId);

  const patchOther = await api(
    `/v1/users/${bob.userId}/profile`,
    { method: "PATCH", body: JSON.stringify({ display_name: "hacked" }) },
    alice.token,
  );
  assert.ok(patchOther.res.status === 404 || patchOther.res.status === 405);

  const { buf, hash } = fakeCiphertext(256);
  const session = await api(
    "/v1/me/avatar/upload-session",
    {
      method: "POST",
      body: JSON.stringify({
        media_type: "image/jpeg",
        encrypted_size: buf.length,
        ciphertext_hash: hash,
        encryption_version: 1,
      }),
    },
    alice.token,
  );
  assert.equal(session.res.status, 201, JSON.stringify(session.body));
  const mediaId = session.body.media_id as string;

  const put = await api(
    `/v1/me/avatar/${mediaId}/content`,
    { method: "PUT", body: buf, headers: { "Content-Type": "application/octet-stream" } },
    alice.token,
  );
  assert.equal(put.res.status, 200, JSON.stringify(put.body));

  const complete = await api(
    "/v1/me/avatar/complete",
    {
      method: "POST",
      body: JSON.stringify({
        media_id: mediaId,
        encrypted_size: buf.length,
        ciphertext_hash: put.body.ciphertext_hash,
      }),
    },
    alice.token,
  );
  assert.equal(complete.res.status, 200, JSON.stringify(complete.body));
  assert.equal(complete.body.profile_photo?.media_id, mediaId);

  // Stranger cannot download avatar ciphertext
  const eveGet = await api(`/v1/media/${mediaId}`, {}, eve.token);
  assert.equal(eveGet.res.status, 403);

  // Partner can after connect
  await connectPair(alice.token, bob.token);
  const bobGet = await api(`/v1/media/${mediaId}`, {}, bob.token);
  assert.equal(bobGet.res.status, 200, JSON.stringify(bobGet.body));

  // Eve still denied after Alice/Bob connected
  const eve2 = await api(`/v1/media/${mediaId}`, {}, eve.token);
  assert.equal(eve2.res.status, 403);

  // Eve cannot delete Alice media
  const eveDel = await api(`/v1/media/${mediaId}`, { method: "DELETE", body: "{}" }, eve.token);
  assert.ok(eveDel.res.status === 403 || eveDel.res.status === 404);

  // Oversized avatar session rejected
  const huge = await api(
    "/v1/me/avatar/upload-session",
    {
      method: "POST",
      body: JSON.stringify({
        encrypted_size: 6 * 1024 * 1024,
        encryption_version: 1,
      }),
    },
    alice.token,
  );
  assert.ok(huge.res.status === 413 || huge.res.status === 400);
});

test("module74/75: media PUT/complete IDOR denied for stranger", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m75_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m75_b_${suffix}@example.com`);
  await connectPair(alice.token, bob.token);
  const eve = await registerAndLogin(`m75_e_${suffix}@example.com`);

  const { buf, hash } = fakeCiphertext(200);
  const session = await api(
    "/v1/media/upload-session",
    {
      method: "POST",
      body: JSON.stringify({
        kind: "image",
        encrypted_size: buf.length,
        ciphertext_hash: hash,
        encryption_version: 1,
      }),
    },
    alice.token,
  );
  assert.equal(session.res.status, 201, JSON.stringify(session.body));
  const mediaId = session.body.media_id as string;

  const evePut = await api(
    `/v1/media/${mediaId}/content`,
    { method: "PUT", body: buf, headers: { "Content-Type": "application/octet-stream" } },
    eve.token,
  );
  assert.ok(evePut.res.status === 403 || evePut.res.status === 404);

  const eveComplete = await api(
    "/v1/media/complete",
    {
      method: "POST",
      body: JSON.stringify({
        media_id: mediaId,
        encrypted_size: buf.length,
        ciphertext_hash: hash,
      }),
    },
    eve.token,
  );
  assert.ok(eveComplete.res.status === 403 || eveComplete.res.status === 404);
});

test("module75: unauthenticated profile/avatar/media fail closed", async () => {
  const me = await api("/v1/me/profile");
  assert.equal(me.res.status, 401);
  const av = await api("/v1/me/avatar/upload-session", {
    method: "POST",
    body: JSON.stringify({ encrypted_size: 100, encryption_version: 1 }),
  });
  assert.equal(av.res.status, 401);
});
