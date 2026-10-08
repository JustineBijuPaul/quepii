/**
 * Module 43 — Single-flight outbox flush wired to lifecycle events.
 */

import { api } from "./api";
import { flushOutbox, type QueuedEnvelope } from "./offline-queue";
import { getAccessToken } from "./session";

export type FlushResult = {
  sent: number;
  failed: number;
  paused_auth: boolean;
  sent_ids: string[];
};

type Listener = (result: FlushResult) => void;

const listeners = new Set<Listener>();
let wired = false;

async function sendEnvelope(env: QueuedEnvelope): Promise<void> {
  await api.sendMessage({
    conversation_id: env.conversation_id,
    message_id: env.id,
    recipient_device_id: env.recipient_device_id,
    message_type: env.message_type as
      | "text"
      | "sticker"
      | "media"
      | "voice_note"
      | "reaction"
      | "snap",
    ciphertext: env.ciphertext,
    protocol_header: env.protocol_header,
    protocol_version: env.protocol_version,
    idempotency_key: env.id,
  });
}

export async function runOutboxFlush(): Promise<FlushResult> {
  if (!getAccessToken()) {
    return { sent: 0, failed: 0, paused_auth: true, sent_ids: [] };
  }
  const result = await flushOutbox(sendEnvelope);
  for (const l of listeners) l(result);
  return result;
}

export function onOutboxFlush(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Idempotent: attach online / visibility / interval listeners once per page lifetime. */
export function ensureOutboxLifecycle(): () => void {
  if (typeof window === "undefined") return () => undefined;
  if (wired) return () => undefined;
  wired = true;

  const onOnline = () => {
    void runOutboxFlush();
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") void runOutboxFlush();
  };
  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVisible);
  // Startup flush (after auth pages hydrate)
  void runOutboxFlush();
  const tick = window.setInterval(() => {
    void runOutboxFlush();
  }, 30_000);

  return () => {
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onVisible);
    window.clearInterval(tick);
    wired = false;
  };
}
