/**
 * Module 43 — Mobile encrypted outbox (SecureStore-backed JSON index).
 * Ciphertext envelopes only; mirrors web state machine labels.
 */

import { createSecureStore } from "./secure-storage";

export type OutboxStatus =
  | "QUEUED"
  | "SENDING"
  | "SENT"
  | "DELIVERED"
  | "RETRY_WAIT"
  | "FAILED";

export type PendingVoiceFile = {
  kind: "voice_note" | "image" | "snap" | "video";
  file_path: string;
  media_key: string;
  nonce: string;
  ciphertext_hash: string;
  mime: string;
  duration_seconds?: number;
  media_id?: string;
};

export type MobileQueuedEnvelope = {
  id: string;
  conversation_id: string;
  recipient_device_id: string;
  message_type: string;
  ciphertext: string;
  protocol_header?: string;
  protocol_version: number;
  pending_media?: PendingVoiceFile;
  created_at: string;
  updated_at: string;
  attempts: number;
  status: OutboxStatus;
  next_retry_at: string | null;
  last_error_code: string | null;
};

const OUTBOX_KEY = "quepii.outbox.v1";

let flushing = false;

async function loadAll(testMode = false): Promise<MobileQueuedEnvelope[]> {
  const store = createSecureStore(testMode);
  const raw = await store.getItem(OUTBOX_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as MobileQueuedEnvelope[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveAll(rows: MobileQueuedEnvelope[], testMode = false): Promise<void> {
  const store = createSecureStore(testMode);
  await store.setItem(OUTBOX_KEY, JSON.stringify(rows));
}

export async function enqueueEncryptedMobile(
  envelope: Omit<
    MobileQueuedEnvelope,
    "attempts" | "created_at" | "updated_at" | "status" | "next_retry_at" | "last_error_code"
  >,
  testMode = false,
): Promise<MobileQueuedEnvelope> {
  const now = new Date().toISOString();
  const row: MobileQueuedEnvelope = {
    ...envelope,
    created_at: now,
    updated_at: now,
    attempts: 0,
    status: "QUEUED",
    next_retry_at: null,
    last_error_code: null,
  };
  const all = await loadAll(testMode);
  const without = all.filter((r) => r.id !== row.id);
  without.push(row);
  await saveAll(without, testMode);
  return row;
}

export async function listOutboxMobile(testMode = false): Promise<MobileQueuedEnvelope[]> {
  const all = await loadAll(testMode);
  return all.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export async function replaceOutboxMobile(row: MobileQueuedEnvelope, testMode = false): Promise<void> {
  const all = await loadAll(testMode);
  const next = all.some((r) => r.id === row.id)
    ? all.map((r) => (r.id === row.id ? { ...row, updated_at: new Date().toISOString() } : r))
    : [...all, { ...row, updated_at: new Date().toISOString() }];
  await saveAll(next, testMode);
}

export async function clearOutboxMobile(testMode = false): Promise<void> {
  const store = createSecureStore(testMode);
  await store.deleteItem(OUTBOX_KEY);
}

export async function requeueFailed(
  id: string,
  testMode = false,
): Promise<MobileQueuedEnvelope | null> {
  const all = await loadAll(testMode);
  const existing = all.find((r) => r.id === id);
  if (!existing || existing.status !== "FAILED") return existing ?? null;
  const next: MobileQueuedEnvelope = {
    ...existing,
    status: "QUEUED",
    next_retry_at: null,
    last_error_code: null,
    updated_at: new Date().toISOString(),
  };
  await saveAll(all.map((r) => (r.id === id ? next : r)), testMode);
  return next;
}

export async function flushOutboxMobile(
  send: (env: MobileQueuedEnvelope) => Promise<void>,
  testMode = false,
): Promise<{ sent: number; failed: number; sent_ids: string[] }> {
  if (flushing) return { sent: 0, failed: 0, sent_ids: [] };
  flushing = true;
  let sent = 0;
  let failed = 0;
  const sent_ids: string[] = [];
  try {
    const items = await listOutboxMobile(testMode);
    const now = Date.now();
    const next: MobileQueuedEnvelope[] = [];
    for (const item of items) {
      if (item.status === "FAILED" || item.status === "SENT" || item.status === "DELIVERED") {
        next.push(item);
        continue;
      }
      if (item.status === "RETRY_WAIT" && item.next_retry_at) {
        if (new Date(item.next_retry_at).getTime() > now) {
          next.push(item);
          continue;
        }
      }
      const attempting = {
        ...item,
        status: "SENDING" as const,
        attempts: item.attempts + 1,
        updated_at: new Date().toISOString(),
      };
      try {
        await send(attempting);
        sent += 1;
        sent_ids.push(item.id);
        // drop from queue on success
      } catch {
        failed += 1;
        const fresh = (await loadAll(testMode)).find((r) => r.id === item.id) ?? attempting;
        next.push({
          ...fresh,
          attempts: attempting.attempts,
          status: attempting.attempts >= 8 ? "FAILED" : "RETRY_WAIT",
          next_retry_at: new Date(Date.now() + Math.min(300_000, 30_000 * 2 ** attempting.attempts)).toISOString(),
          last_error_code: "SEND_FAILED",
          updated_at: new Date().toISOString(),
        });
      }
    }
    await saveAll(next, testMode);
  } finally {
    flushing = false;
  }
  return { sent, failed, sent_ids };
}
