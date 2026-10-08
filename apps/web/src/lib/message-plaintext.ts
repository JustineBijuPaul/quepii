/**
 * Local plaintext for messages this browser sent or decrypted.
 * The server only stores ciphertext, and the sender cannot open that
 * ciphertext again after the ratchet key is discarded.
 */

import { openString, sealString, VAULT_PREFIX } from "./vault";

const DB_NAME = "quepii-plaintext-v1";
const STORE = "messages";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveMessagePlaintext(messageId: string, plaintext: string): Promise<void> {
  if (!messageId || !plaintext) return;
  const sealed = await sealString(plaintext);
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(sealed, messageId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadMessagePlaintext(messageId: string): Promise<string | null> {
  const db = await openDb();
  const raw = await new Promise<string | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(messageId);
    req.onsuccess = () => resolve(req.result as string | undefined);
    req.onerror = () => reject(req.error);
  });
  if (!raw) return null;
  if (!raw.startsWith(VAULT_PREFIX)) {
    await saveMessagePlaintext(messageId, raw);
  }
  return openString(raw);
}

/** Seal any older plaintext rows the first time the vault is available. */
export async function sealLegacyPlaintext(): Promise<void> {
  const db = await openDb();
  const rows = await new Promise<Array<[string, string]>>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const out: Array<[string, string]> = [];
    const req = tx.objectStore(STORE).openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return resolve(out);
      if (typeof cursor.value === "string" && !cursor.value.startsWith(VAULT_PREFIX)) {
        out.push([String(cursor.key), cursor.value]);
      }
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
  });
  for (const [id, value] of rows) {
    await saveMessagePlaintext(id, value);
  }
}
