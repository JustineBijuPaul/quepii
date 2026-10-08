/**
 * Module 45 — Conversation sync helpers for the web client.
 *
 * Server message listing is newest-first with cursors for *older* pages.
 * Reconnect recovery therefore re-fetches the latest page (no cursor) and
 * upserts by message_id. Older pagination uses the saved older cursor.
 */

import { api } from "./api";
import { decodeBytes, getLocalDeviceId, getMessagingProtocol } from "./keystore";
import { loadMessagePlaintext, saveMessagePlaintext } from "./message-plaintext";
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
  message_type?: string;
  created_at: string;
  plaintext?: string;
  decrypt_error?: string;
  delivery?: UiDelivery;
};

async function decryptRow(
  m: {
    message_id: string;
    ciphertext: string;
    protocol_header?: string;
    sender_device_id?: string;
    message_type?: string;
    created_at: string;
  },
): Promise<SyncedChatMessage> {
  const localDeviceId = await getLocalDeviceId().catch(() => null);
  const own = Boolean(localDeviceId && m.sender_device_id === localDeviceId);
  const row: SyncedChatMessage = {
    message_id: m.message_id,
    ciphertext: m.ciphertext,
    protocol_header: m.protocol_header,
    sender_device_id: m.sender_device_id,
    message_type: m.message_type,
    created_at: m.created_at,
    // Inbound rows have no tick until the partner's copy is this device.
    // Own rows are "sent" until a real receipt arrives.
    delivery: own ? "sent" : undefined,
  };
  const cached = await loadMessagePlaintext(m.message_id).catch(() => null);
  if (cached) {
    row.plaintext = cached;
    return row;
  }

  // Ciphertext we sent is keyed for the partner. Opening it as if we were
  // the recipient creates a bogus session and still fails authentication.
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
      void saveMessagePlaintext(m.message_id, row.plaintext).catch(() => undefined);
      // Chat sync runs on the open conversation. Read is clamped server-side
      // when the user has turned receipts off. No plaintext is sent.
      const chatOpen =
        typeof document !== "undefined" && document.visibilityState === "visible";
      void api.ackMessage(m.message_id, chatOpen ? "read" : "delivered").catch(() => undefined);
    } catch {
      row.decrypt_error = "CRYPTO_VERIFICATION_FAILED";
    }
  }
  return row;
}

/** Initial / reconnect: newest page, merge into existing, never regress delivery. */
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
    decrypted.push(await decryptRow(m));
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
  if (sync.next_cursor) {
    await saveSyncCursor(conversationId, sync.next_cursor);
  }
  return { messages: merged, olderCursor: sync.next_cursor };
}

/** Load older history using persisted cursor. */
export async function syncOlderMessages(
  conversationId: string,
  existing: SyncedChatMessage[],
): Promise<{ messages: SyncedChatMessage[]; olderCursor: string | null; exhausted: boolean }> {
  const cursor = await loadSyncCursor(conversationId);
  if (!cursor) {
    return { messages: existing, olderCursor: null, exhausted: true };
  }
  const sync = await api.syncMessages(conversationId, cursor);
  const decrypted: SyncedChatMessage[] = [];
  const ordered = [...(sync.messages ?? [])].sort((a, b) =>
    String(a.created_at).localeCompare(String(b.created_at)),
  );
  for (const m of ordered) {
    decrypted.push(await decryptRow(m));
  }
  const merged = upsertByMessageId(existing, decrypted);
  if (sync.next_cursor) {
    await saveSyncCursor(conversationId, sync.next_cursor);
  }
  return {
    messages: merged,
    olderCursor: sync.next_cursor,
    exhausted: !sync.next_cursor || (sync.messages?.length ?? 0) === 0,
  };
}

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
  };
  return upsertByMessageId(existing, [incoming]);
}
