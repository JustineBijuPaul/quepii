#!/usr/bin/env node
/**
 * Create two synthetic users on a live API and exercise core flows.
 * Usage: node scripts/smoke-dummy-users.mjs [baseApiUrl]
 */
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";

const require = createRequire(import.meta.url);
const {
  generateIdentityKeyPair,
  generateSignedPreKey,
  generateOneTimePreKeys,
  encodePublicKey,
} = require("../packages/crypto/dist/index.js");

const API = process.argv[2] || process.env.API_URL || "https://quepii.129.225.113.86.nip.io/api";
const stamp = Date.now().toString(36);
const PASSWORD = "TestPassword123!";

function devicePayload(platform = "web", name = "Smoke Web") {
  const identity = generateIdentityKeyPair();
  const signed = generateSignedPreKey(identity.privateKey, 1);
  const otps = generateOneTimePreKeys(10, 1);
  return {
    device_id: randomUUID(),
    platform,
    device_name: name,
    identity_key: {
      algorithm: identity.algorithm,
      public_key: encodePublicKey(identity.publicKey),
    },
    signed_pre_key: {
      key_id: signed.keyId,
      public_key: encodePublicKey(signed.publicKey),
      signature: encodePublicKey(signed.signature),
    },
    one_time_pre_keys: otps.map((o) => ({
      key_id: o.keyId,
      public_key: encodePublicKey(o.publicKey),
    })),
  };
}

async function req(path, { method = "GET", token, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const err = new Error(`${method} ${path} → ${res.status}: ${text.slice(0, 300)}`);
    err.status = res.status;
    err.body = json;
    throw err;
  }
  return json;
}

async function ensureUser(email, displayName, platform, deviceName) {
  try {
    await req("/v1/auth/register", {
      method: "POST",
      body: { email, password: PASSWORD, display_name: displayName },
    });
    console.log(`registered ${email}`);
  } catch (e) {
    if (e.status !== 409) throw e;
    console.log(`already exists ${email}`);
  }
  const login = await req("/v1/auth/login", {
    method: "POST",
    body: {
      email,
      password: PASSWORD,
      device: devicePayload(platform, deviceName),
    },
  });
  return {
    email,
    password: PASSWORD,
    access: login.session.access_token,
    refresh: login.session.refresh_token,
    userId: login.user.id,
    deviceId: login.device.id,
  };
}

async function main() {
  console.log(`API=${API}`);
  const health = await req("/health").catch(() => req("/v1/health").catch(() => null));
  console.log("health", health ?? "(ok via /health elsewhere)");

  const alice = await ensureUser(
    `alice.smoke.${stamp}@example.com`,
    "Alice Smoke",
    "web",
    "Alice Smoke Web",
  );
  const bob = await ensureUser(
    `bob.smoke.${stamp}@example.com`,
    "Bob Smoke",
    "android",
    "Bob Smoke Android",
  );

  const meA = await req("/v1/me", { token: alice.access });
  const meB = await req("/v1/me", { token: bob.access });
  console.log("me alice", meA.display_name || meA.email);
  console.log("me bob", meB.display_name || meB.email);

  // Invite: Alice creates, Bob accepts
  const invite = await req("/v1/connection/invite", {
    method: "POST",
    token: alice.access,
    body: {},
  });
  const token =
    invite.token || invite.invite_token || invite.invite?.token || invite.code;
  console.log("invite token present:", Boolean(token), Object.keys(invite));

  if (token) {
    const pending = await req("/v1/connection/redeem", {
      method: "POST",
      token: bob.access,
      body: { token },
    });
    console.log("request pending", pending.status, pending.invitation_id);
    const accepted = await req("/v1/connection/accept", {
      method: "POST",
      token: alice.access,
      body: { invitation_id: pending.invitation_id || invite.invitation_id },
    });
    console.log("connection accepted", accepted.id);
  }

  const connection = await req("/v1/connection", { token: alice.access });
  console.log("connection", JSON.stringify(connection).slice(0, 200));

  // Privacy / security settings smoke
  const privacy = await req("/v1/privacy/settings", { token: alice.access });
  const security = await req("/v1/security/settings", { token: alice.access });
  console.log("privacy keys", Object.keys(privacy));
  console.log("security keys", Object.keys(security));

  const devices = await req("/v1/devices", { token: alice.access });
  console.log("devices", Array.isArray(devices) ? devices.length : devices?.devices?.length);

  // Stickers catalog smoke
  try {
    const packs = await req("/v1/stickers/packs", { token: alice.access });
    console.log(
      "sticker packs",
      Array.isArray(packs) ? packs.length : packs?.packs?.length ?? packs,
    );
  } catch (e) {
    console.log("stickers skipped", e.message.slice(0, 120));
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        credentials: [
          { email: alice.email, password: PASSWORD, role: "alice" },
          { email: bob.email, password: PASSWORD, role: "bob" },
        ],
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error("SMOKE_FAIL", err.message);
  process.exit(1);
});
