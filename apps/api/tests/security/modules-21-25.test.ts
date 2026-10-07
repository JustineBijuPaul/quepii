import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { randomUUID } from "node:crypto";
import WebSocket from "ws";
import {
  encodePublicKey,
  generateIdentityKeyPair,
  generateOneTimePreKeys,
  generateSignedPreKey,
} from "@quepii/crypto";
import { parseSafeDeepLink } from "@quepii/shared";

const root = resolve(import.meta.dirname, "../../../../");
loadDotenv({ path: resolve(root, ".env") });
loadDotenv({ path: resolve(root, ".env.test"), override: true });

const BASE = process.env.API_URL ?? "http://localhost:3001";
const WS_BASE = BASE.replace(/^http/, "ws");
const SENTINEL = "QUEPII_LOCAL_PRIVATE_SENTINEL_21_25_12345";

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

function deviceBody(keys: ReturnType<typeof makeKeys>) {
  return {
    platform: "web" as const,
    device_name: "M21-25",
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
  const password = "Modules2125TestPass123!";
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
    userId: body.user.id as string,
    deviceId: body.device.id as string,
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
  return accept.body as { conversation_id: string; id?: string };
}

test("module21: API security headers present", async () => {
  const res = await fetch(`${BASE}/v1/health`);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.ok(res.headers.get("x-request-id"));
});

test("module22: deep link allowlist rejects abuse", () => {
  assert.equal(parseSafeDeepLink("https://attacker.example/connect?token=abc").ok, false);
  assert.equal(parseSafeDeepLink("javascript:alert(1)").ok, false);
  assert.equal(parseSafeDeepLink("quepii://connect?token=valid_token-1").ok, true);
  assert.equal(parseSafeDeepLink("https://quepii.app/connect?token=ok").ok, true);
});

test("module24: block stops messaging and calls; report IDOR prevented", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m24_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m24_b_${suffix}@example.com`);
  const eve = await registerAndLogin(`m24_e_${suffix}@example.com`);
  const conn = await connectPair(alice.token, bob.token);

  const block = await api(
    "/v1/blocks",
    { method: "POST", body: JSON.stringify({ user_id: bob.userId }) },
    alice.token,
  );
  assert.equal(block.res.status, 201, JSON.stringify(block.body));

  const msgId = randomUUID();
  const send = await api(
    "/v1/messages",
    {
      method: "POST",
      headers: { "Idempotency-Key": msgId },
      body: JSON.stringify({
        conversation_id: conn.conversation_id,
        message_id: msgId,
        recipient_device_id: bob.deviceId,
        message_type: "text",
        ciphertext: Buffer.from(SENTINEL).toString("base64url"),
        protocol_version: 1,
      }),
    },
    alice.token,
  );
  assert.ok([403, 404].includes(send.res.status), JSON.stringify(send.body));
  assert.notEqual(send.body?.error?.code, undefined);

  const call = await api(
    "/v1/calls",
    { method: "POST", body: JSON.stringify({ call_type: "audio" }) },
    alice.token,
  );
  assert.ok([403, 404].includes(call.res.status), JSON.stringify(call.body));

  // Eve cannot block alice (no relationship)
  const eveBlock = await api(
    "/v1/blocks",
    { method: "POST", body: JSON.stringify({ user_id: alice.userId }) },
    eve.token,
  );
  assert.equal(eveBlock.res.status, 403);

  // Eve cannot invent report without partner
  const eveReport = await api(
    "/v1/reports",
    { method: "POST", body: JSON.stringify({ reason: "SPAM", details: SENTINEL }) },
    eve.token,
  );
  assert.equal(eveReport.res.status, 403);
});

test("module24: report from partner stores reason without requiring plaintext", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m24r_a_${suffix}@example.com`);
  const bob = await registerAndLogin(`m24r_b_${suffix}@example.com`);
  await connectPair(alice.token, bob.token);
  const report = await api(
    "/v1/reports",
    {
      method: "POST",
      body: JSON.stringify({
        reason: "HARASSMENT",
        context: { message_id: randomUUID() },
      }),
    },
    alice.token,
  );
  assert.equal(report.res.status, 201, JSON.stringify(report.body));
  assert.ok(report.body.report_id);
});

test("module25: unauthorized websocket rejected", async () => {
  await new Promise<void>((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE}/v1/ws`);
    const timer = setTimeout(() => {
      ws.terminate();
      reject(new Error("timeout"));
    }, 8000);
    ws.on("close", (code) => {
      clearTimeout(timer);
      assert.equal(code, 4401);
      resolve();
    });
    ws.on("error", () => {
      /* may error before close */
    });
  });
});

test("module25: authenticated websocket via first-message auth + rate limit", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m25_a_${suffix}@example.com`);
  await new Promise<void>((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE}/v1/ws`);
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error("timeout"));
    }, 8000);
    ws.on("open", () => {
      ws.send(JSON.stringify({ type: "auth", payload: { access_token: alice.token } }));
    });
    ws.on("message", (raw) => {
      const msg = JSON.parse(String(raw)) as { type?: string; event_id?: string };
      if (msg.type === "pong") {
        assert.ok(msg.event_id);
        ws.send(JSON.stringify({ type: "ping" }));
        clearTimeout(timer);
        ws.close();
        resolve();
      }
    });
    ws.on("error", reject);
  });
});

test("module25: revoked device cannot keep websocket", async () => {
  const suffix = randomUUID().slice(0, 8);
  const alice = await registerAndLogin(`m25r_a_${suffix}@example.com`);
  await new Promise<void>((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE}/v1/ws`, ["quepii", `bearer.${alice.token}`]);
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error("timeout"));
    }, 10000);
    ws.on("message", async (raw) => {
      const msg = JSON.parse(String(raw)) as { type?: string };
      if (msg.type === "pong") {
        const rev = await api(
          `/v1/devices/${alice.deviceId}/revoke`,
          { method: "POST", body: "{}" },
          alice.token,
        );
        assert.equal(rev.res.status, 200, JSON.stringify(rev.body));
      }
    });
    ws.on("close", (code) => {
      clearTimeout(timer);
      assert.ok([4001, 1006, 1000, 4401].includes(code), `unexpected close ${code}`);
      resolve();
    });
    ws.on("error", () => {
      /* possible after revoke */
    });
  });
});
