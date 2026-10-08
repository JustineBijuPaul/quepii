/**
 * Module 45/50 — Conversation sync for mobile.
 */

import * as FileSystem from "expo-file-system";
import { AppState } from "react-native";
import { api } from "./api";
import { decodeBytes, getMessagingProtocol } from "./keystore";
import { getDeviceId } from "./session";
import {
  loadSyncCursor,
  mergeDelivery,
  saveSyncCursor,
  upsertByMessageId,
  type UiDelivery,
} from "./sync-state";

export type SyncedChatMessage = {
  message_id: string;
  ciphertext: string;
  protocol_header?: string;
  sender_device_id?: string;
  created_at: string;
  plaintext?: string;
  decrypt_error?: string;
  delivery?: UiDelivery;
  message_type?: string;
};

/** Module 88 — apply WS envelope without full sync round-trip (decrypt deferred). */
export function applyInboundWsMessage(
  existing: SyncedChatMessage[],
  payload: Record<string, unknown>,
): SyncedChatMessage[] {
  const message_id = String(payload.message_id ?? "");
  if (!message_id) return existing;
  const incoming: SyncedChatMessage = {
    message_id,
    ciphertext: String(payload.ciphertext ?? ""),
    protocol_header: payload.protocol_header ? String(payload.protocol_header) : undefined,
    sender_device_id: payload.sender_device_id ? String(payload.sender_device_id) : undefined,
    created_at: String(payload.created_at ?? new Date().toISOString()),
    message_type: payload.message_type ? String(payload.message_type) : undefined,
  };
  return upsertByMessageId(existing, [incoming]);
}

const PLAINTEXT_FILE = "quepii-plaintext.json";

async function readPlaintextCache(): Promise<Record<string, string>> {
  try {
    if (!FileSystem.documentDirectory) return {};
    const path = FileSystem.documentDirectory + PLAINTEXT_FILE;
    const info = await FileSystem.getInfoAsync(path);
    if (!info.exists) return {};
    const parsed = JSON.parse(await FileSystem.readAsStringAsync(path)) as Record<string, string>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function rememberPlaintext(messageId: string, plaintext: string): Promise<void> {
  if (!FileSystem.documentDirectory || !messageId || !plaintext) return;
  const path = FileSystem.documentDirectory + PLAINTEXT_FILE;
  const cache = await readPlaintextCache();
  cache[messageId] = plaintext;
  await FileSystem.writeAsStringAsync(path, JSON.stringify(cache));
}

async function decryptRow(m: {
  message_id: string;
  ciphertext: string;
  protocol_header?: string;
  sender_device_id?: string;
  created_at: string;
  message_type?: string;
}): Promise<SyncedChatMessage> {
  const localDeviceId = await getDeviceId().catch(() => null);
  const own = Boolean(localDeviceId && m.sender_device_id === localDeviceId);
  const row: SyncedChatMessage = {
    message_id: m.message_id,
    ciphertext: m.ciphertext,
    protocol_header: m.protocol_header,
    sender_device_id: m.sender_device_id,
    created_at: m.created_at,
    delivery: own ? "sent" : undefined,
    message_type: m.message_type,
  };
  const cached = (await readPlaintextCache())[m.message_id];
  if (cached) {
    row.plaintext = cached;
    return row;
  }
  if (own) {
    row.decrypt_error = "LOCAL_COPY_UNAVAILABLE";
    return row;
  }
  if (m.protocol_header && m.sender_device_id) {
    try {
      const protocol = await getMessagingProtocol();
      const plain = await protocol.decrypt(
        m.sender_device_id,
        decodeBytes(m.ciphertext),
        decodeBytes(m.protocol_header),
      );
      row.plaintext = new TextDecoder().decode(plain);
      void rememberPlaintext(m.message_id, row.plaintext).catch(() => undefined);
      const foreground = AppState.currentState === "active";
      void api.ackMessage(m.message_id, foreground ? "read" : "delivered").catch(() => undefined);
    } catch {
      row.decrypt_error = "CRYPTO_VERIFICATION_FAILED";
    }
  }
  return row;
}

export async function syncLatestMessages(
  conversationId: string,
  existing: SyncedChatMessage[] = [],
): Promise<{ messages: SyncedChatMessage[]; olderCursor: string | null }> {
  const sync = await api.syncMessages(conversationId);
  const decrypted: SyncedChatMessage[] = [];
  const ordered = [...(sync.messages ?? [])].sort((a, b) =>
    String(a.created_at).localeCompare(String(b.created_at)),
  );
  for (const m of ordered) {
    decrypted.push(await decryptRow(m as SyncedChatMessage));
  }
  const merged = upsertByMessageId(existing, decrypted).map((row) => {
    const prev = existing.find((e) => e.message_id === row.message_id);
    if (!prev) return row;
    return {
      ...prev,
      ...row,
      plaintext: row.plaintext ?? prev.plaintext,
      delivery: row.delivery ? mergeDelivery(prev.delivery, row.delivery) : prev.delivery,
    };
  });
  if (sync.next_cursor) await saveSyncCursor(conversationId, sync.next_cursor);
  return { messages: merged, olderCursor: sync.next_cursor };
}

export async function syncOlderMessages(
  conversationId: string,
  existing: SyncedChatMessage[],
): Promise<{ messages: SyncedChatMessage[]; exhausted: boolean }> {
  const cursor = await loadSyncCursor(conversationId);
  if (!cursor) return { messages: existing, exhausted: true };
  const sync = await api.syncMessages(conversationId, cursor);
  const decrypted: SyncedChatMessage[] = [];
  const ordered = [...(sync.messages ?? [])].sort((a, b) =>
    String(a.created_at).localeCompare(String(b.created_at)),
  );
  for (const m of ordered) {
    decrypted.push(await decryptRow(m as SyncedChatMessage));
  }
  const merged = upsertByMessageId(existing, decrypted);
  if (sync.next_cursor) await saveSyncCursor(conversationId, sync.next_cursor);
  return {
    messages: merged,
    exhausted: !sync.next_cursor || (sync.messages?.length ?? 0) === 0,
  };
}
