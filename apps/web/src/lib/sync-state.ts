/**
 * Module 45 — Local sync cursor + message id reconciliation helpers.
 * Cursor advances only after a batch is applied successfully.
 */

const DB_NAME = "quepii-sync-v1";
const STORE = "cursors";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadSyncCursor(conversationId: string): Promise<string | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(conversationId);
    req.onsuccess = () => {
      const v = req.result as { cursor?: string } | string | undefined;
      if (!v) resolve(null);
      else if (typeof v === "string") resolve(v);
      else resolve(v.cursor ?? null);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveSyncCursor(conversationId: string, cursor: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put({ cursor, updated_at: new Date().toISOString() }, conversationId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearSyncState(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

/** Merge by message_id; prefer plaintext / higher delivery rank; never regress read→sent. */
export type UiDelivery = "sending" | "queued" | "sent" | "delivered" | "read" | "failed" | "retrying";

const RANK: Record<UiDelivery, number> = {
  sending: 1,
  queued: 1,
  retrying: 1,
  failed: 2,
  sent: 3,
  delivered: 4,
  read: 5,
};

export function mergeDelivery(prev: UiDelivery | undefined, next: UiDelivery): UiDelivery {
  if (!prev) return next;
  return RANK[next] >= RANK[prev] ? next : prev;
}

/** Apply a partner receipt without regressing a higher local state. */
export function applyReceipt<T extends { message_id: string; delivery?: UiDelivery }>(
  list: T[],
  messageId: string,
  status: "delivered" | "read",
): T[] {
  return list.map((m) =>
    m.message_id === messageId ? { ...m, delivery: mergeDelivery(m.delivery, status) } : m,
  );
}

export function upsertByMessageId<T extends { message_id: string }>(
  list: T[],
  incoming: T[],
): T[] {
  const map = new Map<string, T>();
  for (const m of list) map.set(m.message_id, m);
  for (const m of incoming) {
    const prev = map.get(m.message_id);
    map.set(m.message_id, prev ? { ...prev, ...m } : m);
  }
  return [...map.values()].sort((a, b) => {
    const at = "created_at" in a ? String((a as { created_at?: string }).created_at) : "";
    const bt = "created_at" in b ? String((b as { created_at?: string }).created_at) : "";
    return bt.localeCompare(at);
  });
}
