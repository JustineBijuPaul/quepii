/**
 * Module 44 — Durable E2EE session store for mobile.
 * Session records (opaque bytes) are base64-encoded in SecureStore
 * (Android Keystore / iOS Keychain via expo-secure-store).
 */

import type { SessionStore } from "@quepii/crypto";
import { createSecureStore, type SecureStore } from "./secure-storage";

const PREFIX = "quepii.session.v1.";

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return typeof btoa !== "undefined"
    ? btoa(s)
    : Buffer.from(bytes).toString("base64");
}

function fromBase64(encoded: string): Uint8Array {
  if (typeof atob !== "undefined") {
    const bin = atob(encoded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(encoded, "base64"));
}

export class SecureSessionStore implements SessionStore {
  private memory = new Map<string, Uint8Array>();
  private store: SecureStore;
  private indexKey = "quepii.session.v1.__index";

  constructor(testMode = false) {
    this.store = createSecureStore(testMode);
  }

  private async loadIndex(): Promise<string[]> {
    const raw = await this.store.getItem(this.indexKey);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as string[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private async saveIndex(ids: string[]): Promise<void> {
    await this.store.setItem(this.indexKey, JSON.stringify([...new Set(ids)]));
  }

  async saveSession(remoteDeviceId: string, record: Uint8Array): Promise<void> {
    const copy = new Uint8Array(record);
    this.memory.set(remoteDeviceId, copy);
    await this.store.setItem(PREFIX + remoteDeviceId, toBase64(copy));
    const idx = await this.loadIndex();
    if (!idx.includes(remoteDeviceId)) {
      idx.push(remoteDeviceId);
      await this.saveIndex(idx);
    }
  }

  async loadSession(remoteDeviceId: string): Promise<Uint8Array | null> {
    const hit = this.memory.get(remoteDeviceId);
    if (hit) return new Uint8Array(hit);
    const raw = await this.store.getItem(PREFIX + remoteDeviceId);
    if (!raw) return null;
    const bytes = fromBase64(raw);
    this.memory.set(remoteDeviceId, bytes);
    return new Uint8Array(bytes);
  }

  async deleteSession(remoteDeviceId: string): Promise<void> {
    this.memory.delete(remoteDeviceId);
    await this.store.deleteItem(PREFIX + remoteDeviceId);
    const idx = (await this.loadIndex()).filter((id) => id !== remoteDeviceId);
    await this.saveIndex(idx);
  }

  async wipeAll(): Promise<void> {
    const idx = await this.loadIndex();
    for (const id of idx) {
      await this.store.deleteItem(PREFIX + id);
    }
    await this.store.deleteItem(this.indexKey);
    this.memory.clear();
  }
}
