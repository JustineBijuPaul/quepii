/**
 * Module 43 — Single-flight outbox flush wired to lifecycle events.
 */

import { api } from "./api";
import { flushOutbox, type QueuedEnvelope } from "./offline-queue";
import { getAccessToken } from "./session";
import { prepareQueuedVoice } from "./voice-prepare";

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
  const ready = env.pending_media ? await prepareQueuedVoice(env) : env;
  if (!ready.ciphertext) throw new Error("NETWORK");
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
    ciphertext: ready.ciphertext,
    protocol_header: ready.protocol_header,
    protocol_version: ready.protocol_version,
    idempotency_key: env.id,
  });
  const mediaId = ready.pending_media?.media_id;
  if (mediaId) {
    await api.linkMessageMedia(env.id, mediaId).catch(() => undefined);
    if (ready.pending_media?.kind === "snap") {
      await api
        .createSnap({
          message_id: env.id,
          media_id: mediaId,
          conversation_id: env.conversation_id,
          view_once: true,
        })
        .catch(() => undefined);
    }
  }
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
