import { decodePublicKey, encodePublicKey } from "@quepii/crypto";
import * as FileSystem from "expo-file-system";

function pathFor(id: string): string | null {
  if (!FileSystem.documentDirectory) return null;
  return `${FileSystem.documentDirectory}quepii-voice-${id}.bin`;
}

/** Store ciphertext only. The wrapping key stays on the outbox row in the keystore. */
export async function writeVoiceCiphertext(id: string, bytes: Uint8Array): Promise<string> {
  const path = pathFor(id);
  if (!path) throw new Error("VOICE_FILE_UNAVAILABLE");
  await FileSystem.writeAsStringAsync(path, encodePublicKey(bytes));
  return path;
}

export async function readVoiceCiphertext(path: string): Promise<Uint8Array> {
  const raw = await FileSystem.readAsStringAsync(path);
  return decodePublicKey(raw);
}

export async function deleteVoiceCiphertext(path: string | undefined): Promise<void> {
  if (!path) return;
  await FileSystem.deleteAsync(path, { idempotent: true }).catch(() => undefined);
}
