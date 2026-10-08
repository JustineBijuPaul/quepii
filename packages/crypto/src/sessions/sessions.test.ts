import assert from "node:assert/strict";
import { test } from "node:test";
import {
  generateIdentityKeyPair,
  generateOneTimePreKeys,
  generateSignedPreKey,
  verifySignedPreKey,
} from "../identity/index.js";
import {
  MemorySessionStore,
  X3DHSessionProtocol,
  type DeviceCryptoStore,
  type LocalPreKeyMaterial,
} from "./index.js";

function makeDeviceStore(
  identity: ReturnType<typeof generateIdentityKeyPair>,
  prekeys: LocalPreKeyMaterial,
): DeviceCryptoStore {
  return {
    async getIdentity() {
      return identity;
    },
    async getLocalPreKeys() {
      return prekeys;
    },
    async consumeOneTimePreKey(keyId: number) {
      prekeys.oneTimePreKeys.delete(keyId);
    },
  };
}

test("signed prekey verifies against Ed25519 identity", () => {
  const identity = generateIdentityKeyPair();
  const spk = generateSignedPreKey(identity.privateKey, 7);
  assert.equal(verifySignedPreKey(identity.publicKey, spk), true);

  const other = generateIdentityKeyPair();
  assert.equal(verifySignedPreKey(other.publicKey, spk), false);

  const tampered = { ...spk, publicKey: new Uint8Array(spk.publicKey) };
  tampered.publicKey[0] ^= 1;
  assert.equal(verifySignedPreKey(identity.publicKey, tampered), false);
});

test("X3DH session: encrypt/decrypt round-trip + replay/tamper rejection", async () => {
  const aliceId = generateIdentityKeyPair();
  const bobId = generateIdentityKeyPair();
  const bobSpk = generateSignedPreKey(bobId.privateKey, 1);
  const bobOtps = generateOneTimePreKeys(3, 10);
  const bobPrekeys: LocalPreKeyMaterial = {
    signedPreKey: bobSpk,
    oneTimePreKeys: new Map(bobOtps.map((o) => [o.keyId, o])),
  };

  const aliceStore = new MemorySessionStore();
  const bobStore = new MemorySessionStore();
  const alice = new X3DHSessionProtocol(aliceStore, makeDeviceStore(aliceId, {
    signedPreKey: generateSignedPreKey(aliceId.privateKey, 1),
    oneTimePreKeys: new Map(),
  }));
  const bob = new X3DHSessionProtocol(bobStore, makeDeviceStore(bobId, bobPrekeys));

  const bobDeviceId = "11111111-1111-1111-1111-111111111111";
  const aliceDeviceId = "22222222-2222-2222-2222-222222222222";

  await alice.processPreKeyBundle({
    deviceId: bobDeviceId,
    identityKey: bobId.publicKey,
    identityAlgorithm: bobId.algorithm,
    signedPreKey: {
      keyId: bobSpk.keyId,
      publicKey: bobSpk.publicKey,
      signature: bobSpk.signature,
    },
    oneTimePreKey: {
      keyId: bobOtps[0]!.keyId,
      publicKey: bobOtps[0]!.publicKey,
    },
  });

  const plaintext = new TextEncoder().encode("QUEPII_PLAINTEXT_SENTINEL_12345");
  const sealed = await alice.encrypt(bobDeviceId, plaintext);
  const opened = await bob.decrypt(aliceDeviceId, sealed.ciphertext, sealed.protocolHeader);
  assert.equal(new TextDecoder().decode(opened), "QUEPII_PLAINTEXT_SENTINEL_12345");

  await assert.rejects(
    () => bob.decrypt(aliceDeviceId, sealed.ciphertext, sealed.protocolHeader),
    /replayed/,
  );

  const tampered = new Uint8Array(sealed.ciphertext);
  tampered[0] ^= 0xff;
  // Establish a fresh session for tamper test
  const bob2Prekeys: LocalPreKeyMaterial = {
    signedPreKey: bobSpk,
    oneTimePreKeys: new Map(bobOtps.slice(1).map((o) => [o.keyId, o])),
  };
  const bob2Store = new MemorySessionStore();
  const alice2Store = new MemorySessionStore();
  const alice2 = new X3DHSessionProtocol(alice2Store, makeDeviceStore(aliceId, {
    signedPreKey: generateSignedPreKey(aliceId.privateKey, 2),
    oneTimePreKeys: new Map(),
  }));
  const bob2 = new X3DHSessionProtocol(bob2Store, makeDeviceStore(bobId, bob2Prekeys));
  await alice2.processPreKeyBundle({
    deviceId: bobDeviceId,
    identityKey: bobId.publicKey,
    signedPreKey: {
      keyId: bobSpk.keyId,
      publicKey: bobSpk.publicKey,
      signature: bobSpk.signature,
    },
    oneTimePreKey: {
      keyId: bobOtps[1]!.keyId,
      publicKey: bobOtps[1]!.publicKey,
    },
  });
  const sealed2 = await alice2.encrypt(bobDeviceId, plaintext);
  const badCt = new Uint8Array(sealed2.ciphertext);
  badCt[3] ^= 1;
  await assert.rejects(
    () => bob2.decrypt(aliceDeviceId, badCt, sealed2.protocolHeader),
    /CRYPTO_VERIFICATION_FAILED/,
  );
});

test("decrypt recovers when the receiver already started its own session", async () => {
  const aliceId = generateIdentityKeyPair();
  const bobId = generateIdentityKeyPair();
  const aliceSpk = generateSignedPreKey(aliceId.privateKey, 1);
  const bobSpk = generateSignedPreKey(bobId.privateKey, 1);
  const bobOtps = generateOneTimePreKeys(1, 30);
  const aliceDeviceId = "33333333-3333-3333-3333-333333333333";
  const bobDeviceId = "44444444-4444-4444-4444-444444444444";
  const alice = new X3DHSessionProtocol(
    new MemorySessionStore(),
    makeDeviceStore(aliceId, {
      signedPreKey: aliceSpk,
      oneTimePreKeys: new Map(),
    }),
  );
  const bob = new X3DHSessionProtocol(
    new MemorySessionStore(),
    makeDeviceStore(bobId, {
      signedPreKey: bobSpk,
      oneTimePreKeys: new Map(bobOtps.map((o) => [o.keyId, o])),
    }),
  );
  await bob.processPreKeyBundle({
    deviceId: aliceDeviceId,
    identityKey: aliceId.publicKey,
    signedPreKey: {
      keyId: aliceSpk.keyId,
      publicKey: aliceSpk.publicKey,
      signature: aliceSpk.signature,
    },
  });
  await alice.processPreKeyBundle({
    deviceId: bobDeviceId,
    identityKey: bobId.publicKey,
    signedPreKey: {
      keyId: bobSpk.keyId,
      publicKey: bobSpk.publicKey,
      signature: bobSpk.signature,
    },
    oneTimePreKey: { keyId: bobOtps[0]!.keyId, publicKey: bobOtps[0]!.publicKey },
  });
  const sealed = await alice.encrypt(bobDeviceId, new TextEncoder().encode("from-alice"));
  const opened = await bob.decrypt(aliceDeviceId, sealed.ciphertext, sealed.protocolHeader);
  assert.equal(new TextDecoder().decode(opened), "from-alice");
});

test("Module 69: concurrent encrypt on same session does not corrupt counters", async () => {
  const aliceId = generateIdentityKeyPair();
  const bobId = generateIdentityKeyPair();
  const bobSpk = generateSignedPreKey(bobId.privateKey, 1);
  const bobOtps = generateOneTimePreKeys(1, 20);
  const bobPrekeys: LocalPreKeyMaterial = {
    signedPreKey: bobSpk,
    oneTimePreKeys: new Map(bobOtps.map((o) => [o.keyId, o])),
  };
  const aliceStore = new MemorySessionStore();
  const bobStore = new MemorySessionStore();
  const alice = new X3DHSessionProtocol(
    aliceStore,
    makeDeviceStore(aliceId, {
      signedPreKey: generateSignedPreKey(aliceId.privateKey, 1),
      oneTimePreKeys: new Map(),
    }),
  );
  const bob = new X3DHSessionProtocol(bobStore, makeDeviceStore(bobId, bobPrekeys));
  const bobDeviceId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  const aliceDeviceId = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
  await alice.processPreKeyBundle({
    deviceId: bobDeviceId,
    identityKey: bobId.publicKey,
    signedPreKey: {
      keyId: bobSpk.keyId,
      publicKey: bobSpk.publicKey,
      signature: bobSpk.signature,
    },
    oneTimePreKey: { keyId: bobOtps[0]!.keyId, publicKey: bobOtps[0]!.publicKey },
  });

  const payloads = ["m0", "m1", "m2", "m3", "m4"].map((s) => new TextEncoder().encode(s));
  const sealed = await Promise.all(payloads.map((p) => alice.encrypt(bobDeviceId, p)));
  const opened = [];
  for (const s of sealed) {
    opened.push(new TextDecoder().decode(await bob.decrypt(aliceDeviceId, s.ciphertext, s.protocolHeader)));
  }
  assert.deepEqual(opened.sort(), ["m0", "m1", "m2", "m3", "m4"]);
  assert.equal(await alice.getSessionState(bobDeviceId), "ACTIVE");
  await alice.revokeSession(bobDeviceId);
  assert.equal(await alice.getSessionState(bobDeviceId), "REVOKED");
  await assert.rejects(() => alice.encrypt(bobDeviceId, payloads[0]!), /SESSION_INVALID/);
});

test("X3DH rejects key substitution on signed prekey", async () => {
  const aliceId = generateIdentityKeyPair();
  const bobId = generateIdentityKeyPair();
  const attacker = generateIdentityKeyPair();
  const bobSpk = generateSignedPreKey(bobId.privateKey, 1);
  const attackerSpk = generateSignedPreKey(attacker.privateKey, 1);

  const alice = new X3DHSessionProtocol(
    new MemorySessionStore(),
    makeDeviceStore(aliceId, {
      signedPreKey: generateSignedPreKey(aliceId.privateKey, 1),
      oneTimePreKeys: new Map(),
    }),
  );

  await assert.rejects(
    () =>
      alice.processPreKeyBundle({
        deviceId: "33333333-3333-3333-3333-333333333333",
        identityKey: bobId.publicKey,
        signedPreKey: {
          keyId: attackerSpk.keyId,
          publicKey: attackerSpk.publicKey,
          signature: attackerSpk.signature,
        },
      }),
    /signed prekey signature invalid/,
  );

  await assert.rejects(
    () =>
      alice.processPreKeyBundle({
        deviceId: "33333333-3333-3333-3333-333333333333",
        identityKey: bobId.publicKey,
        signedPreKey: {
          keyId: bobSpk.keyId,
          publicKey: attackerSpk.publicKey,
          signature: bobSpk.signature,
        },
      }),
    /signed prekey signature invalid/,
  );
});

test("prekey flight keeps the one-time key id until the peer replies", async () => {
  const aliceId = generateIdentityKeyPair();
  const bobId = generateIdentityKeyPair();
  const bobSpk = generateSignedPreKey(bobId.privateKey, 1);
  const bobOtps = generateOneTimePreKeys(1, 5);
  const aliceDeviceId = "55555555-5555-5555-5555-555555555555";
  const bobDeviceId = "66666666-6666-6666-6666-666666666666";
  const alice = new X3DHSessionProtocol(
    new MemorySessionStore(),
    makeDeviceStore(aliceId, {
      signedPreKey: generateSignedPreKey(aliceId.privateKey, 1),
      oneTimePreKeys: new Map(),
    }),
  );
  const bob = new X3DHSessionProtocol(
    new MemorySessionStore(),
    makeDeviceStore(bobId, {
      signedPreKey: bobSpk,
      oneTimePreKeys: new Map(bobOtps.map((o) => [o.keyId, o])),
    }),
  );
  await alice.processPreKeyBundle({
    deviceId: bobDeviceId,
    identityKey: bobId.publicKey,
    signedPreKey: {
      keyId: bobSpk.keyId,
      publicKey: bobSpk.publicKey,
      signature: bobSpk.signature,
    },
    oneTimePreKey: { keyId: bobOtps[0]!.keyId, publicKey: bobOtps[0]!.publicKey },
  });
  const first = await alice.encrypt(bobDeviceId, new TextEncoder().encode("one"));
  const second = await alice.encrypt(bobDeviceId, new TextEncoder().encode("two"));
  assert.equal(first.protocolHeader[1]! & 2, 2);
  assert.equal(second.protocolHeader[1]! & 2, 2);
  assert.equal(
    new TextDecoder().decode(await bob.decrypt(aliceDeviceId, first.ciphertext, first.protocolHeader)),
    "one",
  );
  assert.equal(
    new TextDecoder().decode(await bob.decrypt(aliceDeviceId, second.ciphertext, second.protocolHeader)),
    "two",
  );
  const reply = await bob.encrypt(aliceDeviceId, new TextEncoder().encode("back"));
  assert.equal(reply.protocolHeader[1]! & 1, 0);
  assert.equal(
    new TextDecoder().decode(await alice.decrypt(bobDeviceId, reply.ciphertext, reply.protocolHeader)),
    "back",
  );
});

test("a failed decrypt does not leave a usable session", async () => {
  const aliceId = generateIdentityKeyPair();
  const bobId = generateIdentityKeyPair();
  const bobSpk = generateSignedPreKey(bobId.privateKey, 1);
  const bobOtps = generateOneTimePreKeys(1, 4);
  const aliceDeviceId = "77777777-7777-7777-7777-777777777777";
  const bobDeviceId = "88888888-8888-8888-8888-888888888888";
  const bobStore = new MemorySessionStore();
  const alice = new X3DHSessionProtocol(
    new MemorySessionStore(),
    makeDeviceStore(aliceId, {
      signedPreKey: generateSignedPreKey(aliceId.privateKey, 1),
      oneTimePreKeys: new Map(),
    }),
  );
  const bob = new X3DHSessionProtocol(
    bobStore,
    makeDeviceStore(bobId, {
      signedPreKey: bobSpk,
      oneTimePreKeys: new Map(),
    }),
  );
  await alice.processPreKeyBundle({
    deviceId: bobDeviceId,
    identityKey: bobId.publicKey,
    signedPreKey: {
      keyId: bobSpk.keyId,
      publicKey: bobSpk.publicKey,
      signature: bobSpk.signature,
    },
    oneTimePreKey: { keyId: bobOtps[0]!.keyId, publicKey: bobOtps[0]!.publicKey },
  });
  const sealed = await alice.encrypt(bobDeviceId, new TextEncoder().encode("lost"));
  await assert.rejects(
    () => bob.decrypt(aliceDeviceId, sealed.ciphertext, sealed.protocolHeader),
    /one-time prekey unavailable/,
  );
  assert.equal(await bob.getSessionState(aliceDeviceId), "NO_SESSION");
});
