import { gcm } from "@noble/ciphers/aes";
import { x25519 } from "@noble/curves/ed25519";
import { hkdf } from "@noble/hashes/hkdf";
import { sha256 } from "@noble/hashes/sha2";
import { concatBytes, randomBytes } from "@noble/hashes/utils";
import {
  IDENTITY_ALGORITHMS,
  base64UrlToBytes,
  bytesToBase64Url,
  identityToAgreementPrivate,
  identityToAgreementPublic,
  verifySignedPreKey,
  type IdentityKeyPair,
} from "../identity/index.js";
import type { MessagingProtocol, PreKeyBundle, SessionStore } from "./index.js";

/**
 * Quepii Session v1 — X3DH (Signal X3DH spec) + symmetric-key ratchet
 * (Double Ratchet §Symmetric-key ratchet) using Noble primitives.
 *
 * Module 70: Full DH Double Ratchet via libsignal remains Gate 1 BLOCKED
 * (see protocol/registry.ts). No custom Double Ratchet primitives.
 */

export const SESSION_PROTOCOL_VERSION = 1;
export const SESSION_INFO = new TextEncoder().encode("QuepiiX3DHv1");
export const CHAIN_INFO = new TextEncoder().encode("QuepiiChainV1");
export const MSG_INFO = new TextEncoder().encode("QuepiiMsgV1");
export const NEXT_INFO = new TextEncoder().encode("QuepiiNextV1");

/**
 * Explicit crypto session lifecycle (Module 69).
 * User-facing UI should map these to plain language, not crypto jargon.
 */
export type SessionStateLabel =
  | "NO_SESSION"
  | "NONE" // legacy alias of NO_SESSION
  | "INITIALIZING"
  | "INITIATING" // legacy
  | "PREKEY_FETCH"
  | "HANDSHAKE"
  | "ESTABLISHING" // legacy handshake-in-progress
  | "ESTABLISHED"
  | "ACTIVE"
  | "ROTATING"
  | "REKEYING" // legacy alias of ROTATING
  | "RESTORING"
  | "REKEY_REQUIRED"
  | "REVOKED"
  | "EXPIRED"
  | "MIGRATION_REQUIRED"
  | "RECOVERY_REQUIRED"
  | "SUSPENDED"
  | "FAILED";

const USABLE_SEND_STATES = new Set<SessionStateLabel>([
  "ACTIVE",
  "ESTABLISHED",
  "ESTABLISHING",
  "ROTATING",
  "REKEYING",
  "RESTORING",
]);

const BLOCKED_STATES = new Set<SessionStateLabel>([
  "REVOKED",
  "EXPIRED",
  "SUSPENDED",
  "FAILED",
  "MIGRATION_REQUIRED",
  "RECOVERY_REQUIRED",
  "REKEY_REQUIRED",
  "NO_SESSION",
  "NONE",
]);

/** Per-remote-device serialization — prevents concurrent ratchet corruption. */
function createSessionLock() {
  const tails = new Map<string, Promise<unknown>>();
  return async function withSessionLock<T>(remoteDeviceId: string, fn: () => Promise<T>): Promise<T> {
    const prev = tails.get(remoteDeviceId) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const next = prev.then(() => gate, () => gate);
    tails.set(remoteDeviceId, next);
    await prev.catch(() => undefined);
    try {
      return await fn();
    } finally {
      release();
      if (tails.get(remoteDeviceId) === next) tails.delete(remoteDeviceId);
    }
  };
}

export interface LocalPreKeyMaterial {
  signedPreKey: { keyId: number; publicKey: Uint8Array; privateKey: Uint8Array };
  oneTimePreKeys: Map<number, { publicKey: Uint8Array; privateKey: Uint8Array }>;
}

export interface DeviceCryptoStore {
  getIdentity(): Promise<IdentityKeyPair>;
  getLocalPreKeys(): Promise<LocalPreKeyMaterial>;
  consumeOneTimePreKey(keyId: number): Promise<void>;
}

interface SessionRecord {
  state: SessionStateLabel;
  rootKey: Uint8Array;
  sendChainKey: Uint8Array;
  recvChainKey: Uint8Array;
  sendCounter: number;
  recvCounter: number;
  usedRecvCounters: number[];
  remoteIdentityPublic: Uint8Array;
  remoteIdentityAlgorithm: string;
  localEphemeralPublic?: Uint8Array;
  pendingSpkId?: number;
  pendingOpkId?: number;
}

/** version|flags|spk|opk|ek(32)|ik(32)|counter|nonce(12) */
const HEADER_LEN = 1 + 1 + 4 + 4 + 32 + 32 + 4 + 12;

function kdf(ikm: Uint8Array, info: Uint8Array, length = 32): Uint8Array {
  return hkdf(sha256, ikm, new Uint8Array(32), info, length);
}

function ratchetNext(chainKey: Uint8Array): { nextChain: Uint8Array; messageKey: Uint8Array } {
  return {
    messageKey: kdf(chainKey, MSG_INFO, 32),
    nextChain: kdf(chainKey, NEXT_INFO, 32),
  };
}

function encodeHeader(input: {
  isPreKey: boolean;
  spkId: number;
  opkId: number;
  ephemeralPublic: Uint8Array;
  identityPublic: Uint8Array;
  counter: number;
  nonce: Uint8Array;
}): Uint8Array {
  const out = new Uint8Array(HEADER_LEN);
  const view = new DataView(out.buffer);
  out[0] = SESSION_PROTOCOL_VERSION;
  out[1] = (input.isPreKey ? 1 : 0) | (input.opkId > 0 ? 2 : 0);
  view.setUint32(2, input.spkId >>> 0, false);
  view.setUint32(6, input.opkId >>> 0, false);
  out.set(input.ephemeralPublic, 10);
  out.set(input.identityPublic, 42);
  view.setUint32(74, input.counter >>> 0, false);
  out.set(input.nonce, 78);
  return out;
}

function decodeHeader(header: Uint8Array) {
  if (header.length < HEADER_LEN) {
    throw new Error("CRYPTO_VERIFICATION_FAILED: malformed protocol header");
  }
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
  const version = header[0]!;
  if (version !== SESSION_PROTOCOL_VERSION) {
    throw new Error("CRYPTO_VERIFICATION_FAILED: unsupported protocol version");
  }
  const flags = header[1]!;
  return {
    version,
    isPreKey: (flags & 1) !== 0,
    hasOpk: (flags & 2) !== 0,
    spkId: view.getUint32(2, false),
    opkId: view.getUint32(6, false),
    ephemeralPublic: header.slice(10, 42),
    identityPublic: header.slice(42, 74),
    counter: view.getUint32(74, false),
    nonce: header.slice(78, 90),
  };
}

function serializeSession(record: SessionRecord): Uint8Array {
  const json = JSON.stringify({
    state: record.state,
    rootKey: bytesToBase64Url(record.rootKey),
    sendChainKey: bytesToBase64Url(record.sendChainKey),
    recvChainKey: bytesToBase64Url(record.recvChainKey),
    sendCounter: record.sendCounter,
    recvCounter: record.recvCounter,
    usedRecvCounters: record.usedRecvCounters,
    remoteIdentityPublic: bytesToBase64Url(record.remoteIdentityPublic),
    remoteIdentityAlgorithm: record.remoteIdentityAlgorithm,
    localEphemeralPublic: record.localEphemeralPublic
      ? bytesToBase64Url(record.localEphemeralPublic)
      : undefined,
    pendingSpkId: record.pendingSpkId,
    pendingOpkId: record.pendingOpkId,
  });
  return new TextEncoder().encode(json);
}

function deserializeSession(bytes: Uint8Array): SessionRecord {
  const raw = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
  return {
    state: raw.state as SessionStateLabel,
    rootKey: base64UrlToBytes(String(raw.rootKey)),
    sendChainKey: base64UrlToBytes(String(raw.sendChainKey)),
    recvChainKey: base64UrlToBytes(String(raw.recvChainKey)),
    sendCounter: Number(raw.sendCounter),
    recvCounter: Number(raw.recvCounter),
    usedRecvCounters: Array.isArray(raw.usedRecvCounters)
      ? (raw.usedRecvCounters as number[])
      : [],
    remoteIdentityPublic: base64UrlToBytes(String(raw.remoteIdentityPublic)),
    remoteIdentityAlgorithm: String(raw.remoteIdentityAlgorithm),
    localEphemeralPublic: raw.localEphemeralPublic
      ? base64UrlToBytes(String(raw.localEphemeralPublic))
      : undefined,
    pendingSpkId: raw.pendingSpkId === undefined ? undefined : Number(raw.pendingSpkId),
    pendingOpkId: raw.pendingOpkId === undefined ? undefined : Number(raw.pendingOpkId),
  };
}

function deriveInitiatorChains(dhSecret: Uint8Array) {
  const rootKey = kdf(dhSecret, SESSION_INFO, 32);
  return {
    rootKey,
    sendChainKey: kdf(rootKey, concatBytes(CHAIN_INFO, new TextEncoder().encode("init-send")), 32),
    recvChainKey: kdf(rootKey, concatBytes(CHAIN_INFO, new TextEncoder().encode("init-recv")), 32),
  };
}

function deriveResponderChains(dhSecret: Uint8Array) {
  const rootKey = kdf(dhSecret, SESSION_INFO, 32);
  return {
    rootKey,
    sendChainKey: kdf(rootKey, concatBytes(CHAIN_INFO, new TextEncoder().encode("init-recv")), 32),
    recvChainKey: kdf(rootKey, concatBytes(CHAIN_INFO, new TextEncoder().encode("init-send")), 32),
  };
}

function x3dhInitiate(
  localIdentity: IdentityKeyPair,
  ephemeralPrivate: Uint8Array,
  bundle: PreKeyBundle,
): Uint8Array {
  const alg = bundle.identityAlgorithm ?? IDENTITY_ALGORITHMS.ED25519;
  const ika = identityToAgreementPrivate(localIdentity.privateKey, localIdentity.algorithm);
  const ikb = identityToAgreementPublic(bundle.identityKey, alg);
  const parts = [
    x25519.getSharedSecret(ika, bundle.signedPreKey.publicKey),
    x25519.getSharedSecret(ephemeralPrivate, ikb),
    x25519.getSharedSecret(ephemeralPrivate, bundle.signedPreKey.publicKey),
  ];
  if (bundle.oneTimePreKey) {
    parts.push(x25519.getSharedSecret(ephemeralPrivate, bundle.oneTimePreKey.publicKey));
  }
  return concatBytes(...parts);
}

function x3dhRespond(
  localIdentity: IdentityKeyPair,
  localSpkPrivate: Uint8Array,
  localOpkPrivate: Uint8Array | null,
  remoteIdentityPublic: Uint8Array,
  remoteIdentityAlgorithm: string,
  remoteEphemeralPublic: Uint8Array,
): Uint8Array {
  const ikb = identityToAgreementPrivate(localIdentity.privateKey, localIdentity.algorithm);
  const ika = identityToAgreementPublic(remoteIdentityPublic, remoteIdentityAlgorithm);
  const parts = [
    x25519.getSharedSecret(localSpkPrivate, ika),
    x25519.getSharedSecret(ikb, remoteEphemeralPublic),
    x25519.getSharedSecret(localSpkPrivate, remoteEphemeralPublic),
  ];
  if (localOpkPrivate) {
    parts.push(x25519.getSharedSecret(localOpkPrivate, remoteEphemeralPublic));
  }
  return concatBytes(...parts);
}

export class MemorySessionStore implements SessionStore {
  private readonly sessions = new Map<string, Uint8Array>();

  async saveSession(remoteDeviceId: string, record: Uint8Array): Promise<void> {
    this.sessions.set(remoteDeviceId, record);
  }

  async loadSession(remoteDeviceId: string): Promise<Uint8Array | null> {
    return this.sessions.get(remoteDeviceId) ?? null;
  }

  async deleteSession(remoteDeviceId: string): Promise<void> {
    this.sessions.delete(remoteDeviceId);
  }
}

export class X3DHSessionProtocol implements MessagingProtocol {
  private readonly withLock = createSessionLock();

  constructor(
    private readonly store: SessionStore,
    private readonly deviceStore: DeviceCryptoStore,
    private readonly remoteIdentityAlgorithm: string = IDENTITY_ALGORITHMS.ED25519,
  ) {}

  /** Opaque lifecycle probe — never returns key material. */
  async getSessionState(remoteDeviceId: string): Promise<SessionStateLabel> {
    const loaded = await this.store.loadSession(remoteDeviceId);
    if (!loaded) return "NO_SESSION";
    return deserializeSession(loaded).state;
  }

  async processPreKeyBundle(bundle: PreKeyBundle): Promise<void> {
    return this.withLock(bundle.deviceId, async () => {
      const alg = bundle.identityAlgorithm ?? this.remoteIdentityAlgorithm;
      if (
        !verifySignedPreKey(bundle.identityKey, {
          keyId: bundle.signedPreKey.keyId,
          publicKey: bundle.signedPreKey.publicKey,
          signature: bundle.signedPreKey.signature,
        })
      ) {
        throw new Error("CRYPTO_VERIFICATION_FAILED: signed prekey signature invalid");
      }

      const localIdentity = await this.deviceStore.getIdentity();
      const ephemeralPrivate = x25519.utils.randomPrivateKey();
      const ephemeralPublic = x25519.getPublicKey(ephemeralPrivate);
      const dhSecret = x3dhInitiate(localIdentity, ephemeralPrivate, {
        ...bundle,
        identityAlgorithm: alg,
      });
      // Ephemeral private used only for X3DH; discarded after SK derivation (FS for EK).
      ephemeralPrivate.fill(0);

      const keys = deriveInitiatorChains(dhSecret);
      const record: SessionRecord = {
        state: "ACTIVE",
        rootKey: keys.rootKey,
        sendChainKey: keys.sendChainKey,
        recvChainKey: keys.recvChainKey,
        sendCounter: 0,
        recvCounter: 0,
        usedRecvCounters: [],
        remoteIdentityPublic: bundle.identityKey,
        remoteIdentityAlgorithm: alg,
        localEphemeralPublic: ephemeralPublic,
        pendingSpkId: bundle.signedPreKey.keyId,
        pendingOpkId: bundle.oneTimePreKey?.keyId,
      };
      await this.store.saveSession(bundle.deviceId, serializeSession(record));
    });
  }

  async encrypt(
    remoteDeviceId: string,
    plaintext: Uint8Array,
  ): Promise<{ ciphertext: Uint8Array; protocolHeader: Uint8Array }> {
    return this.withLock(remoteDeviceId, async () => {
      const loaded = await this.store.loadSession(remoteDeviceId);
      if (!loaded) {
        throw new Error("SESSION_INVALID: no session for remote device");
      }
      const session = deserializeSession(loaded);
      if (!USABLE_SEND_STATES.has(session.state)) {
        throw new Error(`SESSION_INVALID: session state ${session.state}`);
      }

      const localIdentity = await this.deviceStore.getIdentity();
      const { nextChain, messageKey } = ratchetNext(session.sendChainKey);
      const nonce = randomBytes(12);
      const aes = gcm(messageKey, nonce);
      const ciphertext = aes.encrypt(plaintext);
      const counter = session.sendCounter;
      const isPreKey = Boolean(session.localEphemeralPublic);
      const header = encodeHeader({
        isPreKey,
        spkId: session.pendingSpkId ?? 0,
        opkId: session.pendingOpkId ?? 0,
        ephemeralPublic: session.localEphemeralPublic ?? new Uint8Array(32),
        identityPublic: localIdentity.publicKey,
        counter,
        nonce,
      });

      // Advance → persist atomically relative to this session lock before returning ciphertext.
      session.sendChainKey = nextChain;
      session.sendCounter = counter + 1;
      session.state = "ACTIVE";
      // Keep the one-time prekey id on every prekey message until the peer
      // replies. Clearing it made later messages derive a different secret.
      await this.store.saveSession(remoteDeviceId, serializeSession(session));
      return { ciphertext, protocolHeader: header };
    });
  }

  async decrypt(
    remoteDeviceId: string,
    ciphertext: Uint8Array,
    protocolHeader: Uint8Array,
  ): Promise<Uint8Array> {
    return this.withLock(remoteDeviceId, async () => {
      const header = decodeHeader(protocolHeader);
      const loaded = await this.store.loadSession(remoteDeviceId);
      let session: SessionRecord;

      try {
        if (!loaded) {
          if (!header.isPreKey) {
            throw new Error("SESSION_INVALID: missing session for non-prekey message");
          }
          session = await this.establishFromPreKeyMessage(remoteDeviceId, header);
        } else {
          session = deserializeSession(loaded);
        }
      } catch (err) {
        if (loaded && deserializeSession(loaded).recvCounter === 0) {
          await this.store.deleteSession(remoteDeviceId);
        }
        throw err;
      }

      if (BLOCKED_STATES.has(session.state) && session.state !== "NO_SESSION" && session.state !== "NONE") {
        throw new Error(`SESSION_INVALID: session state ${session.state}`);
      }

      if (session.usedRecvCounters.includes(header.counter)) {
        throw new Error("CRYPTO_VERIFICATION_FAILED: replayed message counter");
      }

      const maxSkip = 256;
      if (header.counter < session.recvCounter) {
        throw new Error("CRYPTO_VERIFICATION_FAILED: stale message counter");
      }
      if (header.counter - session.recvCounter > maxSkip) {
        throw new Error("CRYPTO_VERIFICATION_FAILED: message counter skip too large");
      }

      const stepped = this.stepChain(session.recvChainKey, session.recvCounter, header.counter);

      try {
        return await this.openMessage(
          remoteDeviceId,
          session,
          header,
          ciphertext,
          stepped.chain,
          stepped.messageKey,
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : "";
        const unconfirmed = session.recvCounter === 0;
        const authFail = message.includes("authentication/decryption failed");
        // A session that has never opened a message is not evidence the
        // handshake matches. A prekey header can replace it once.
        if (header.isPreKey && unconfirmed && authFail) {
          try {
            const replaced = await this.establishFromPreKeyMessage(remoteDeviceId, header);
            const again = this.stepChain(replaced.recvChainKey, replaced.recvCounter, header.counter);
            return await this.openMessage(
              remoteDeviceId,
              replaced,
              header,
              ciphertext,
              again.chain,
              again.messageKey,
            );
          } catch {
            await this.store.deleteSession(remoteDeviceId);
            throw err;
          }
        }
        // Do not keep sending on a chain the peer has never confirmed.
        if (unconfirmed && authFail) {
          await this.store.deleteSession(remoteDeviceId);
        }
        throw err;
      }
    });
  }

  private stepChain(
    startChain: Uint8Array,
    fromCounter: number,
    toCounter: number,
  ): { chain: Uint8Array; messageKey: Uint8Array } {
    let chain = startChain;
    let messageKey = new Uint8Array(32);
    for (let c = fromCounter; c <= toCounter; c++) {
      const stepped = ratchetNext(chain);
      chain = stepped.nextChain;
      messageKey = stepped.messageKey;
    }
    return { chain, messageKey };
  }

  private async openMessage(
    remoteDeviceId: string,
    session: SessionRecord,
    header: ReturnType<typeof decodeHeader>,
    ciphertext: Uint8Array,
    chain: Uint8Array,
    messageKey: Uint8Array,
  ): Promise<Uint8Array> {
    let plaintext: Uint8Array;
    try {
      plaintext = gcm(messageKey, header.nonce).decrypt(ciphertext);
    } catch {
      throw new Error("CRYPTO_VERIFICATION_FAILED: authentication/decryption failed");
    }
    session.recvChainKey = chain;
    session.recvCounter = header.counter + 1;
    session.usedRecvCounters = [...session.usedRecvCounters, header.counter].slice(-512);
    session.state = "ACTIVE";
    session.localEphemeralPublic = undefined;
    session.pendingOpkId = undefined;
    session.pendingSpkId = undefined;
    await this.store.saveSession(remoteDeviceId, serializeSession(session));
    if (header.hasOpk && header.opkId > 0) {
      await this.deviceStore.consumeOneTimePreKey(header.opkId);
    }
    return plaintext;
  }

  private async establishFromPreKeyMessage(
    remoteDeviceId: string,
    header: ReturnType<typeof decodeHeader>,
  ): Promise<SessionRecord> {
    const localIdentity = await this.deviceStore.getIdentity();
    const localKeys = await this.deviceStore.getLocalPreKeys();
    if (localKeys.signedPreKey.keyId !== header.spkId) {
      throw new Error("CRYPTO_VERIFICATION_FAILED: signed prekey id mismatch");
    }

    let opkPrivate: Uint8Array | null = null;
    if (header.hasOpk && header.opkId > 0) {
      const opk = localKeys.oneTimePreKeys.get(header.opkId);
      if (!opk) {
        throw new Error("CRYPTO_VERIFICATION_FAILED: one-time prekey unavailable");
      }
      opkPrivate = opk.privateKey;
    }

    const remoteIdentityAlgorithm = this.remoteIdentityAlgorithm;
    const dhSecret = x3dhRespond(
      localIdentity,
      localKeys.signedPreKey.privateKey,
      opkPrivate,
      header.identityPublic,
      remoteIdentityAlgorithm,
      header.ephemeralPublic,
    );
    const keys = deriveResponderChains(dhSecret);

    const record: SessionRecord = {
      state: "ESTABLISHING",
      rootKey: keys.rootKey,
      sendChainKey: keys.sendChainKey,
      recvChainKey: keys.recvChainKey,
      sendCounter: 0,
      recvCounter: 0,
      usedRecvCounters: [],
      remoteIdentityPublic: header.identityPublic,
      remoteIdentityAlgorithm,
    };
    // Persist only after the ciphertext authenticates (openMessage).
    return record;
  }

  async revokeSession(remoteDeviceId: string): Promise<void> {
    return this.withLock(remoteDeviceId, async () => {
      const loaded = await this.store.loadSession(remoteDeviceId);
      if (!loaded) return;
      const session = deserializeSession(loaded);
      session.state = "REVOKED";
      // Zero sensitive material after marking revoked (best-effort wipe of persisted copy).
      session.rootKey.fill(0);
      session.sendChainKey.fill(0);
      session.recvChainKey.fill(0);
      await this.store.saveSession(remoteDeviceId, serializeSession(session));
    });
  }

  /** Mark session as requiring protocol migration without destroying recoverable state. */
  async markMigrationRequired(remoteDeviceId: string): Promise<void> {
    return this.withLock(remoteDeviceId, async () => {
      const loaded = await this.store.loadSession(remoteDeviceId);
      if (!loaded) return;
      const session = deserializeSession(loaded);
      if (session.state === "REVOKED") return;
      session.state = "MIGRATION_REQUIRED";
      await this.store.saveSession(remoteDeviceId, serializeSession(session));
    });
  }
}
