/**
 * Module 45 — Sync helpers (mobile). Cursors stored in SecureStore.
 */

import { createSecureStore } from "./secure-storage";

export type UiDelivery =
  | "sending"
  | "queued"
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "retrying";

const RANK: Record<UiDelivery, number> = {
  sending: 1,
  queued: 1,
  retrying: 1,
  failed: 2,
  sent: 3,
  delivered: 4,
  read: 5,
};

const CURSOR_PREFIX = "quepii.sync.cursor.";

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

export async function loadSyncCursor(conversationId: string): Promise<string | null> {
  const store = createSecureStore();
  return store.getItem(CURSOR_PREFIX + conversationId);
}

export async function saveSyncCursor(conversationId: string, cursor: string): Promise<void> {
  const store = createSecureStore();
  await store.setItem(CURSOR_PREFIX + conversationId, cursor);
}

export async function clearSyncCursors(): Promise<void> {
  // SecureStore has no list-all; chat clears known conversation via logout wipe of related keys.
  // Full wipe is handled by deleting account-scoped keys in session.clearLocalState.
}
