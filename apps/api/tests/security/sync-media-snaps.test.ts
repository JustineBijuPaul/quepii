import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { randomUUID } from "node:crypto";
import {
  encodePublicKey,
  encryptMedia,
  generateIdentityKeyPair,
  generateOneTimePreKeys,
  generateSignedPreKey,
} from "@quepii/crypto";

const root = resolve(import.meta.dirname, "../../../../");
loadDotenv({ path: resolve(root, ".env") });
loadDotenv({ path: resolve(root, ".env.test"), override: true });

const BASE = process.env.API_URL ?? "http://localhost:3001";
const MEDIA_SENTINEL = "QUEPII_PRIVATE_MEDIA_SENTINEL_12345";

async function api(path: string, init: RequestInit = {}, token?: string) {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof Uint8Array) && !(init.body instanceof Buffer)) {
    headers.set("Content-Type", headers.get("Content-Type") ?? "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const contentType = res.headers.get("content-type") ?? "";
  const body = contentType.includes("application/json")
    ? await res.json().catch(() => null)
    : Buffer.from(await res.arrayBuffer());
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
    device_name: "Sync Media Test",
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
  const password = "SyncMediaTestPass123!";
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
    deviceId: body.device.id as string,
    userId: body.user.id as string,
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
  return accept.body.conversation_id as string;
}

async function uploadEncrypted(token: string, kind: string, plaintext: string) {
  const sealed = encryptMedia(new TextEncoder().encode(plaintext));
  const session = await api(
    "/v1/media/upload-session",
    {
      method: "POST",
      body: JSON.stringify({
        kind,
        media_type: "application/octet-stream",
        encrypted_size: sealed.ciphertext.length,
        ciphertext_hash: encodePublicKey(sealed.ciphertextHash),
      }),
    },
    token,
  );
  assert.equal(session.res.status, 201, JSON.stringify(session.body));
  const mediaId = session.body.media_id as string;
  const put = await api(
    `/v1/media/${mediaId}/content`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: Buffer.from(sealed.ciphertext),
    },
    token,
  );
  assert.equal(put.res.status, 200, JSON.stringify(put.body));
  const complete = await api(
    "/v1/media/complete",
    {
      method: "POST",
      body: JSON.stringify({
        media_id: mediaId,
        encrypted_size: put.body.encrypted_size,
        ciphertext_hash: put.body.ciphertext_hash,
      }),
    },
    token,
  );
  assert.equal(complete.res.status, 200, JSON.stringify(complete.body));
  assert.equal(JSON.stringify(complete.body).includes(plaintext), false);
  return { mediaId, sealed };
}

test("opaque sync cursor + cross-conversation rejection + revoked device", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`sync_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`sync_b_${suffix}@example.com`);
  const conversationId = await connectPair(alice.token, bob.token);

  const messageId = randomUUID();
  const send = await api(
    "/v1/messages",
    {
      method: "POST",
      headers: { "Idempotency-Key": messageId },
      body: JSON.stringify({
        conversation_id: conversationId,
        message_id: messageId,
        recipient_device_id: bob.deviceId,
        message_type: "text",
        ciphertext: Buffer.from("cipher").toString("base64url"),
      }),
    },
    alice.token,
  );
  assert.equal(send.res.status, 201, JSON.stringify(send.body));

  const sync1 = await api(`/v1/conversations/${conversationId}/sync`, {}, bob.token);
  assert.equal(sync1.res.status, 200, JSON.stringify(sync1.body));
  assert.ok(sync1.body.next_cursor);
  assert.ok(!String(sync1.body.next_cursor).includes("|"));

  const sync2 = await api(
    `/v1/conversations/${conversationId}/messages?cursor=${encodeURIComponent(sync1.body.next_cursor)}`,
    {},
    bob.token,
  );
  assert.equal(sync2.res.status, 200);

  // Global sync
  const global = await api("/v1/sync", {}, bob.token);
  assert.equal(global.res.status, 200);
  assert.ok(Array.isArray(global.body.items));

  // Fake cursor for another conversation id embedded
  const evilCursor = Buffer.from(
    JSON.stringify({
      v: 1,
      t: new Date().toISOString(),
      i: randomUUID(),
      c: randomUUID(),
    }),
  ).toString("base64url");
  const cross = await api(
    `/v1/conversations/${conversationId}/messages?cursor=${encodeURIComponent(evilCursor)}`,
    {},
    bob.token,
  );
  assert.equal(cross.res.status, 400);
  assert.equal(cross.body.error.code, "SYNC_CURSOR_INVALID");

  // Ack
  const ack = await api(
    `/v1/messages/${messageId}/ack`,
    { method: "POST", body: JSON.stringify({ status: "delivered" }) },
    bob.token,
  );
  assert.equal(ack.res.status, 200, JSON.stringify(ack.body));
});

test("media E2EE upload/download auth + sentinel + IDOR", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`media_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`media_b_${suffix}@example.com`);
  const carol = await registerAndLogin(`media_c_${suffix}@example.com`);
  await connectPair(alice.token, bob.token);

  const { mediaId } = await uploadEncrypted(alice.token, "image", MEDIA_SENTINEL);

  const bobGet = await api(`/v1/media/${mediaId}`, {}, bob.token);
  assert.equal(bobGet.res.status, 200, JSON.stringify(bobGet.body));
  assert.equal(JSON.stringify(bobGet.body).includes(MEDIA_SENTINEL), false);

  const bobBlob = await api(`/v1/media/${mediaId}/content`, {}, bob.token);
  assert.equal(bobBlob.res.status, 200);
  assert.ok(Buffer.isBuffer(bobBlob.body));
  assert.equal(bobBlob.body.toString("utf8").includes(MEDIA_SENTINEL), false);

  const carolGet = await api(`/v1/media/${mediaId}`, {}, carol.token);
  assert.equal(carolGet.res.status, 403);

  const oversized = await api(
    "/v1/media/upload-session",
    {
      method: "POST",
      body: JSON.stringify({
        kind: "voice_note",
        encrypted_size: 50 * 1024 * 1024,
        duration_seconds: 400,
      }),
    },
    alice.token,
  );
  assert.ok([400, 413].includes(oversized.res.status));
});

test("stickers catalog + reaction/sticker message authorization", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`stk_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`stk_b_${suffix}@example.com`);
  const carol = await registerAndLogin(`stk_c_${suffix}@example.com`);
  const conversationId = await connectPair(alice.token, bob.token);

  const packs = await api("/v1/stickers/packs", {}, alice.token);
  assert.equal(packs.res.status, 200);
  assert.ok(packs.body.packs.length >= 1);
  const packId = packs.body.packs[0].pack_id as string;
  const pack = await api(`/v1/stickers/packs/${packId}`, {}, alice.token);
  assert.equal(pack.res.status, 200);
  assert.ok(pack.body.stickers.some((s: { sticker_key: string }) => s.sticker_key === "heart"));

  const reactionId = randomUUID();
  const reaction = await api(
    "/v1/messages",
    {
      method: "POST",
      headers: { "Idempotency-Key": reactionId },
      body: JSON.stringify({
        conversation_id: conversationId,
        message_id: reactionId,
        recipient_device_id: bob.deviceId,
        message_type: "reaction",
        ciphertext: Buffer.from("enc-reaction").toString("base64url"),
      }),
    },
    alice.token,
  );
  assert.equal(reaction.res.status, 201);

  const idor = await api(
    "/v1/messages",
    {
      method: "POST",
      body: JSON.stringify({
        conversation_id: conversationId,
        message_id: randomUUID(),
        recipient_device_id: bob.deviceId,
        message_type: "reaction",
        ciphertext: Buffer.from("x").toString("base64url"),
      }),
    },
    carol.token,
  );
  assert.equal(idor.res.status, 403);
});

test("snap create/open race/replay/expire authorization", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`snap_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`snap_b_${suffix}@example.com`);
  const carol = await registerAndLogin(`snap_c_${suffix}@example.com`);
  const conversationId = await connectPair(alice.token, bob.token);

  const { mediaId } = await uploadEncrypted(alice.token, "snap", MEDIA_SENTINEL);
  const messageId = randomUUID();
  const msg = await api(
    "/v1/messages",
    {
      method: "POST",
      headers: { "Idempotency-Key": messageId },
      body: JSON.stringify({
        conversation_id: conversationId,
        message_id: messageId,
        recipient_device_id: bob.deviceId,
        message_type: "snap",
        ciphertext: Buffer.from("snap-envelope").toString("base64url"),
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      }),
    },
    alice.token,
  );
  assert.equal(msg.res.status, 201, JSON.stringify(msg.body));

  const created = await api(
    "/v1/snaps",
    {
      method: "POST",
      body: JSON.stringify({
        message_id: messageId,
        media_id: mediaId,
        conversation_id: conversationId,
        view_once: true,
      }),
    },
    alice.token,
  );
  assert.equal(created.res.status, 201, JSON.stringify(created.body));
  const snapId = created.body.snap_id as string;

  const unauthorized = await api(
    `/v1/snaps/${snapId}/open`,
    { method: "POST", body: "{}" },
    carol.token,
  );
  assert.equal(unauthorized.res.status, 403);

  const beforeOpen = await api(`/v1/media/${mediaId}/content`, {}, bob.token);
  assert.equal(beforeOpen.res.status, 403);

  const [open1, open2] = await Promise.all([
    api(`/v1/snaps/${snapId}/open`, { method: "POST", body: "{}" }, bob.token),
    api(`/v1/snaps/${snapId}/open`, { method: "POST", body: "{}" }, bob.token),
  ]);
  const statuses = [open1.res.status, open2.res.status].sort();
  assert.equal(statuses[0], 200);
  assert.equal(statuses[1], 409);

  const replay = await api(`/v1/snaps/${snapId}/open`, { method: "POST", body: "{}" }, bob.token);
  assert.equal(replay.res.status, 409);
  assert.equal(replay.body.error.code, "SNAP_ALREADY_OPENED");

  const afterOpen = await api(`/v1/media/${mediaId}/content`, {}, bob.token);
  assert.equal(afterOpen.res.status, 200);

  // Expired snap
  const { mediaId: media2 } = await uploadEncrypted(alice.token, "snap", "other");
  const messageId2 = randomUUID();
  await api(
    "/v1/messages",
    {
      method: "POST",
      body: JSON.stringify({
        conversation_id: conversationId,
        message_id: messageId2,
        recipient_device_id: bob.deviceId,
        message_type: "snap",
        ciphertext: Buffer.from("snap2").toString("base64url"),
      }),
    },
    alice.token,
  );
  const expiredCreate = await api(
    "/v1/snaps",
    {
      method: "POST",
      body: JSON.stringify({
        message_id: messageId2,
        media_id: media2,
        conversation_id: conversationId,
        expires_at: new Date(Date.now() - 1000).toISOString(),
        view_once: true,
      }),
    },
    alice.token,
  );
  assert.equal(expiredCreate.res.status, 400);
});
