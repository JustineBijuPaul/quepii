/**
 * Message text kept on the phone so the sender can show it again.
 * The file is ciphertext. The wrapping key lives in the platform keystore.
 */

import { decodePublicKey, encodePublicKey, openAtRest, sealAtRest } from "@quepii/crypto";
import * as FileSystem from "expo-file-system";
import { createSecureStore } from "./secure-storage";

const WRAP_KEY = "quepii.plaintext.wrap";
const FILE = "quepii-plaintext.json";

function filePath(): string | null {
  return FileSystem.documentDirectory ? FileSystem.documentDirectory + FILE : null;
}

async function wrappingKey(): Promise<Uint8Array> {
  const store = createSecureStore();
  const existing = await store.getItem(WRAP_KEY);
  if (existing) return decodePublicKey(existing);
  const key = new Uint8Array(32);
  crypto.getRandomValues(key);
  await store.setItem(WRAP_KEY, encodePublicKey(key));
  return key;
}

export async function readPlaintextCache(): Promise<Record<string, string>> {
  const path = filePath();
  if (!path) return {};
  try {
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) return {};
    const raw = await FileSystem.readAsStringAsync(path);
    if (!raw.startsWith("qv1:")) {
      const legacy = JSON.parse(raw) as Record<string, string>;
      if (legacy && typeof legacy === "object") {
        await writePlaintextCache(legacy).catch(() => undefined);
      }
      return legacy && typeof legacy === "object" ? legacy : {};
    }
    const plain = openAtRest(await wrappingKey(), decodePublicKey(raw.slice(4)));
    const parsed = JSON.parse(new TextDecoder().decode(plain)) as Record<string, string>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export async function writePlaintextCache(cache: Record<string, string>): Promise<void> {
  const path = filePath();
  if (!path) return;
  const sealed = sealAtRest(await wrappingKey(), new TextEncoder().encode(JSON.stringify(cache)));
  await FileSystem.writeAsStringAsync(path, "qv1:" + encodePublicKey(sealed));
}

export async function wipePlaintextCache(): Promise<void> {
  const path = filePath();
  if (path) {
    await FileSystem.deleteAsync(path, { idempotent: true }).catch(() => undefined);
  }
  await createSecureStore().deleteItem(WRAP_KEY).catch(() => undefined);
}
