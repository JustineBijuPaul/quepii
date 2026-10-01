/**
 * Offline outbound queue (Module 23).
 * Stores only already-encrypted envelopes — never plaintext bodies.
 * Survives refresh via IndexedDB; flushed when online with idempotency keys.
 */

const DB_NAME = "quepii-offline-v1";
const STORE = "outbox";

export type QueuedEnvelope = {
  id: string; // message_id / idempotency key
  conversation_id: string;
  recipient_device_id: string;
  message_type: string;
  ciphertext: string;
  protocol_header?: string;
  protocol_version: number;
  created_at: string;
  attempts: number;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueEncrypted(envelope: Omit<QueuedEnvelope, "attempts" | "created_at">) {
  const db = await openDb();
  const row: QueuedEnvelope = {
    ...envelope,
    created_at: new Date().toISOString(),
    attempts: 0,
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(row);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listOutbox(): Promise<QueuedEnvelope[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve((req.result as QueuedEnvelope[]) ?? []);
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
}

export async function flushOutbox(
  send: (env: QueuedEnvelope) => Promise<void>,
): Promise<{ sent: number; failed: number }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { sent: 0, failed: 0 };
  }
  const items = await listOutbox();
  let sent = 0;
  let failed = 0;
  for (const item of items) {
    try {
      await send(item);
      await removeFromOutbox(item.id);
      sent += 1;
    } catch {
      failed += 1;
    }
  }
  return { sent, failed };
}
