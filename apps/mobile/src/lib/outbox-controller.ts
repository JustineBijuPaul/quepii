/**
 * Module 43 — Mobile single-flight outbox flush wired to lifecycle.
 */

import { api } from "./api";
import { flushOutboxMobile, listOutboxMobile, type MobileQueuedEnvelope } from "./offline-outbox";
import { getAccessToken } from "./session";
import { dropVoiceFile, prepareQueuedVoice } from "./voice-prepare";

export type FlushResult = {
  sent: number;
  failed: number;
  pending: number;
  sent_ids: string[];
};

type Listener = (result: FlushResult) => void;
const listeners = new Set<Listener>();

async function sendEnvelope(env: MobileQueuedEnvelope): Promise<void> {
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
  if (ready.pending_media?.media_id) {
    await api.linkMessageMedia(env.id, ready.pending_media.media_id).catch(() => undefined);
    if (ready.pending_media.kind === "snap") {
      await api
        .createSnap({
          message_id: env.id,
          media_id: ready.pending_media.media_id,
          conversation_id: env.conversation_id,
          view_once: true,
        })
        .catch(() => undefined);
    }
  }
  await dropVoiceFile(ready);
}

export async function runOutboxFlush(): Promise<FlushResult> {
  if (!(await getAccessToken())) {
    return { sent: 0, failed: 0, pending: 0, sent_ids: [] };
  }
  const result = await flushOutboxMobile(sendEnvelope);
  const pending = (await listOutboxMobile()).length;
  const full = { ...result, pending };
  for (const l of listeners) l(full);
  return full;
}

export function onOutboxFlush(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
