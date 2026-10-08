/**
 * Module 43 — Mobile single-flight outbox flush wired to lifecycle.
 */

import { api } from "./api";
import { flushOutboxMobile, listOutboxMobile, type MobileQueuedEnvelope } from "./offline-outbox";
import { getAccessToken } from "./session";

export type FlushResult = {
  sent: number;
  failed: number;
  pending: number;
  sent_ids: string[];
};

type Listener = (result: FlushResult) => void;
const listeners = new Set<Listener>();

async function sendEnvelope(env: MobileQueuedEnvelope): Promise<void> {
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
