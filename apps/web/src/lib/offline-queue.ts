/**
 * Module 43 — Encrypted offline outbox.
 *
 * Root cause (prior audit): `flushOutbox` existed but was never invoked from
 * chat lifecycle (online / startup / visibility / WS reconnect).
 *
 * Stores ciphertext envelopes only — never plaintext bodies.
 */

const DB_NAME = "quepii-offline-v2";
const STORE = "outbox";
const DB_VERSION = 2;
const BLOB_STORE = "cipher-blobs";

export type OutboxStatus =
  | "QUEUED"
  | "SENDING"
  | "SENT"
  | "DELIVERED"
  | "RETRY_WAIT"
  | "FAILED";

/** Encrypted media waiting for upload. Ciphertext only — never the photo or audio. */
export type PendingMedia = {
  kind: "voice_note" | "image" | "snap" | "video";
  ciphertext_b64: string;
  /** Ciphertext kept in the blob store when it is too large for the outbox row. */
  blob_id?: string;
  media_key: string;
  nonce: string;
  ciphertext_hash: string;
  mime: string;
  duration_seconds?: number;
  media_id?: string;
};

export type QueuedEnvelope = {
  id: string; // client message_id / idempotency key
  conversation_id: string;
  recipient_device_id: string;
  message_type: string;
  ciphertext: string;
  protocol_header?: string;
  protocol_version: number;
  pending_media?: PendingMedia;
  created_at: string;
  updated_at: string;
  attempts: number;
  status: OutboxStatus;
  next_retry_at: string | null;
  last_error_code: string | null;
  last_attempt_at: string | null;
};

const TERMINAL = new Set<OutboxStatus>(["SENT", "DELIVERED", "FAILED"]);

export function classifySendError(err: unknown): {
  code: string;
  permanent: boolean;
  auth: boolean;
} {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (lower.includes("offline") || lower.includes("network") || lower.includes("failed to fetch")) {
    return { code: "NETWORK", permanent: false, auth: false };
  }
  if (lower.includes("401") || lower.includes("unauthorized") || lower.includes("session")) {
    return { code: "AUTH", permanent: false, auth: true };
  }
  if (lower.includes("403") || lower.includes("forbidden")) {
    return { code: "FORBIDDEN", permanent: true, auth: false };
  }
  if (lower.includes("429") || lower.includes("rate")) {
    return { code: "RATE_LIMITED", permanent: false, auth: false };
  }
  if (lower.includes("5") && (lower.includes("503") || lower.includes("502") || lower.includes("500"))) {
    return { code: "SERVER", permanent: false, auth: false };
  }
  if (lower.includes("validation") || lower.includes("400")) {
    return { code: "VALIDATION", permanent: true, auth: false };
  }
  return { code: "UNKNOWN", permanent: false, auth: false };
}

/** Bounded exponential backoff with jitter (ms). Cap ~5 minutes. */
export function nextRetryDelayMs(attempts: number): number {
  const base = Math.min(30_000 * 2 ** Math.max(0, attempts - 1), 300_000);
  const jitter = Math.floor(Math.random() * Math.min(base * 0.2, 5_000));
  return Math.max(1_000, base + jitter);
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const os = db.createObjectStore(STORE, { keyPath: "id" });
        os.createIndex("by_created", "created_at", { unique: false });
        os.createIndex("by_status", "status", { unique: false });
      }
      if (!db.objectStoreNames.contains(BLOB_STORE)) db.createObjectStore(BLOB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function putCipherBlob(id: string, bytes: Uint8Array): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(BLOB_STORE, "readwrite");
    tx.objectStore(BLOB_STORE).put(bytes, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getCipherBlob(id: string): Promise<Uint8Array | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BLOB_STORE, "readonly");
    const req = tx.objectStore(BLOB_STORE).get(id);
    req.onsuccess = () => resolve((req.result as Uint8Array | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteCipherBlob(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(BLOB_STORE, "readwrite");
    tx.objectStore(BLOB_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function putRow(row: QueuedEnvelope): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(row);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function enqueueEncrypted(
  envelope: Omit<
    QueuedEnvelope,
    | "attempts"
    | "created_at"
    | "updated_at"
    | "status"
    | "next_retry_at"
    | "last_error_code"
    | "last_attempt_at"
  >,
): Promise<QueuedEnvelope> {
  const now = new Date().toISOString();
  const row: QueuedEnvelope = {
    ...envelope,
    created_at: now,
    updated_at: now,
    attempts: 0,
    status: "QUEUED",
    next_retry_at: null,
    last_error_code: null,
    last_attempt_at: null,
  };
  await putRow(row);
  return row;
}

export async function listOutbox(): Promise<QueuedEnvelope[]> {
  const db = await openDb();
  const rows = await new Promise<QueuedEnvelope[]>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve((req.result as QueuedEnvelope[]) ?? []);
    req.onerror = () => reject(req.error);
  });
  return rows.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export async function getOutboxItem(id: string): Promise<QueuedEnvelope | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(id);
    req.onsuccess = () => resolve((req.result as QueuedEnvelope) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function removeFromOutbox(id: string) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearOutbox() {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  // Also drop legacy v1 DB if present
  try {
    indexedDB.deleteDatabase("quepii-offline-v1");
  } catch {
    /* ignore */
  }
}

export async function replaceOutbox(row: QueuedEnvelope): Promise<void> {
  await putRow({ ...row, updated_at: new Date().toISOString() });
}

export async function markOutboxStatus(
  id: string,
  status: OutboxStatus,
  patch: Partial<Pick<QueuedEnvelope, "attempts" | "next_retry_at" | "last_error_code" | "last_attempt_at">> = {},
): Promise<QueuedEnvelope | null> {
  const existing = await getOutboxItem(id);
  if (!existing) return null;
  if (TERMINAL.has(existing.status) && status === "QUEUED") {
    return existing; // prevent DELIVERED/FAILED → QUEUED
  }
  const next: QueuedEnvelope = {
    ...existing,
    ...patch,
    status,
    updated_at: new Date().toISOString(),
  };
  await putRow(next);
  return next;
}

export async function requeueFailed(id: string): Promise<QueuedEnvelope | null> {
  const existing = await getOutboxItem(id);
  if (!existing || existing.status !== "FAILED") return existing;
  return markOutboxStatus(id, "QUEUED", {
    next_retry_at: null,
    last_error_code: null,
  });
}

let flushing = false;

/**
 * Single-flight flush. Processes QUEUED / RETRY_WAIT items in created_at order.
 */
export async function flushOutbox(
  send: (env: QueuedEnvelope) => Promise<void>,
): Promise<{ sent: number; failed: number; paused_auth: boolean; sent_ids: string[] }> {
  if (flushing) return { sent: 0, failed: 0, paused_auth: false, sent_ids: [] };
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { sent: 0, failed: 0, paused_auth: false, sent_ids: [] };
  }
  flushing = true;
  let sent = 0;
  let failed = 0;
  let paused_auth = false;
  const sent_ids: string[] = [];
  try {
    const items = await listOutbox();
    const now = Date.now();
    for (const item of items) {
      if (item.status === "FAILED" || item.status === "SENT" || item.status === "DELIVERED") {
        continue;
      }
      if (item.status === "RETRY_WAIT" && item.next_retry_at) {
        if (new Date(item.next_retry_at).getTime() > now) continue;
      }
      await markOutboxStatus(item.id, "SENDING", {
        last_attempt_at: new Date().toISOString(),
        attempts: item.attempts + 1,
      });
      try {
        await send(item);
        await markOutboxStatus(item.id, "SENT");
        await removeFromOutbox(item.id);
        sent += 1;
        sent_ids.push(item.id);
      } catch (err) {
        const cls = classifySendError(err);
        if (cls.auth) {
          await markOutboxStatus(item.id, "RETRY_WAIT", {
            last_error_code: cls.code,
            next_retry_at: new Date(Date.now() + 60_000).toISOString(),
          });
          paused_auth = true;
          break;
        }
        if (cls.permanent || item.attempts + 1 >= 8) {
          await markOutboxStatus(item.id, "FAILED", { last_error_code: cls.code });
          failed += 1;
          continue;
        }
        const delay = nextRetryDelayMs(item.attempts + 1);
        await markOutboxStatus(item.id, "RETRY_WAIT", {
          last_error_code: cls.code,
          next_retry_at: new Date(Date.now() + delay).toISOString(),
        });
        failed += 1;
      }
    }
  } finally {
    flushing = false;
  }
  return { sent, failed, paused_auth, sent_ids };
}

export function isFlushInFlight(): boolean {
  return flushing;
}
