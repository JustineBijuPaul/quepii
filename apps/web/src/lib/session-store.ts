/**
 * Module 44 — Durable E2EE session store (Web).
 *
 * Replaces in-process MemorySessionStore for ratchet state so app restart
 * does not drop established sessions. Records are opaque Uint8Array blobs
 * produced by X3DHSessionProtocol (already serialized). Never uploaded.
 *
 * Session records are sealed with the same non-exportable key as device keys.
 */

import type { SessionStore } from "@quepii/crypto";
import { openString, sealString, VAULT_PREFIX } from "./vault";

const DB_NAME = "quepii-sessions-v1";
const STORE = "sessions";
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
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

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(encoded: string): Uint8Array {
  const bin = atob(encoded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

type StoredRow = {
  remoteDeviceId: string;
  record_b64: string;
  updated_at: string;
};

export class IndexedDbSessionStore implements SessionStore {
  private memory = new Map<string, Uint8Array>();
  private ready: Promise<void>;

  constructor() {
    this.ready = this.hydrate();
  }

  private async hydrate(): Promise<void> {
    try {
      const db = await openDb();
      const rows = await new Promise<StoredRow[]>((resolve, reject) => {
        const tx = db.transaction(STORE, "readonly");
        const req = tx.objectStore(STORE).getAll();
        req.onsuccess = () => resolve((req.result as StoredRow[]) ?? []);
        req.onerror = () => reject(req.error);
      });
      for (const row of rows) {
        if (row?.remoteDeviceId && row.record_b64) {
          const encoded = await openString(row.record_b64);
          this.memory.set(row.remoteDeviceId, fromBase64(encoded));
          if (!row.record_b64.startsWith(VAULT_PREFIX)) {
            const sealed: StoredRow = {
              remoteDeviceId: row.remoteDeviceId,
              record_b64: await sealString(encoded),
              updated_at: new Date().toISOString(),
            };
            await new Promise<void>((resolve, reject) => {
              const tx = db.transaction(STORE, "readwrite");
              tx.objectStore(STORE).put(sealed, row.remoteDeviceId);
              tx.oncomplete = () => resolve();
              tx.onerror = () => reject(tx.error);
            });
          }
        }
      }
    } catch {
      // Empty store on first use / private mode quirks
    }
  }

  async saveSession(remoteDeviceId: string, record: Uint8Array): Promise<void> {
    await this.ready;
    const copy = new Uint8Array(record);
    this.memory.set(remoteDeviceId, copy);
    const db = await openDb();
    const row: StoredRow = {
      remoteDeviceId,
      record_b64: await sealString(toBase64(copy)),
      updated_at: new Date().toISOString(),
    };
    // Atomic put (single key replace)
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(row, remoteDeviceId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async loadSession(remoteDeviceId: string): Promise<Uint8Array | null> {
    await this.ready;
    const hit = this.memory.get(remoteDeviceId);
    if (hit) return new Uint8Array(hit);
    const db = await openDb();
    const row = await new Promise<StoredRow | null>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(remoteDeviceId);
      req.onsuccess = () => resolve((req.result as StoredRow) ?? null);
      req.onerror = () => reject(req.error);
    });
    if (!row?.record_b64) return null;
    const bytes = fromBase64(await openString(row.record_b64));
    this.memory.set(remoteDeviceId, bytes);
    return new Uint8Array(bytes);
  }

  async deleteSession(remoteDeviceId: string): Promise<void> {
    await this.ready;
    this.memory.delete(remoteDeviceId);
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(remoteDeviceId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}

export async function wipeSessionStore(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}
