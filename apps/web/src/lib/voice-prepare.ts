/**
 * Finish a voice note that was encrypted locally and parked on the message outbox.
 * Upload uses ciphertext only. The media key stays inside the session envelope.
 */

import { decodePublicKey } from "@quepii/crypto";
import { api } from "./api";
import { encodeBytes, getMessagingProtocol } from "./keystore";
import { uploadEncryptedMedia } from "./media";
import { saveMessagePlaintext } from "./message-plaintext";
import { getCipherBlob, deleteCipherBlob, replaceOutbox, type QueuedEnvelope } from "./offline-queue";

export async function prepareQueuedVoice(env: QueuedEnvelope): Promise<QueuedEnvelope> {
  const pending = env.pending_media;
  if (!pending || (env.ciphertext && pending.media_id)) return env;

  let mediaId = pending.media_id;
  if (!mediaId) {
    const ciphertext = pending.blob_id
      ? await getCipherBlob(pending.blob_id)
      : decodePublicKey(pending.ciphertext_b64);
    if (!ciphertext || ciphertext.byteLength === 0) throw new Error("NETWORK");
    const uploaded = await uploadEncryptedMedia(
      {
        ciphertext,
        mediaKey: decodePublicKey(pending.media_key),
        nonce: decodePublicKey(pending.nonce),
        ciphertextHash: decodePublicKey(pending.ciphertext_hash),
      },
      pending.kind,
      pending.mime,
      pending.duration_seconds,
    );
    mediaId = uploaded.mediaId;
    if (pending.blob_id) await deleteCipherBlob(pending.blob_id).catch(() => undefined);
    await replaceOutbox({
      ...env,
      pending_media: { ...pending, media_id: mediaId, ciphertext_b64: "" },
    });
  }

  const plaintext = JSON.stringify({
    media_id: mediaId,
    media_key: pending.media_key,
    nonce: pending.nonce,
    mime: pending.mime,
    ...(pending.duration_seconds != null ? { duration_seconds: pending.duration_seconds } : {}),
    ...(pending.kind === "snap" ? { view_once: true } : {}),
  });

  let protocol = await getMessagingProtocol();
  let sealed;
  try {
    sealed = await protocol.encrypt(env.recipient_device_id, new TextEncoder().encode(plaintext));
  } catch (err) {
    const missing = err instanceof Error && err.message.includes("SESSION_INVALID: no session");
    if (!missing) throw err;
    const bundle = await api.getPrekeyBundle(env.recipient_device_id);
    await protocol.processPreKeyBundle({
      deviceId: bundle.device_id,
      identityKey: decodePublicKey(bundle.identity_key),
      identityAlgorithm: bundle.identity_algorithm,
      signedPreKey: {
        keyId: bundle.signed_pre_key.id,
        publicKey: decodePublicKey(bundle.signed_pre_key.public_key),
        signature: decodePublicKey(bundle.signed_pre_key.signature),
      },
      oneTimePreKey: bundle.one_time_pre_key
        ? {
            keyId: bundle.one_time_pre_key.id,
            publicKey: decodePublicKey(bundle.one_time_pre_key.public_key),
          }
        : undefined,
    });
    sealed = await protocol.encrypt(env.recipient_device_id, new TextEncoder().encode(plaintext));
  }

  const next: QueuedEnvelope = {
    ...env,
    ciphertext: encodeBytes(sealed.ciphertext),
    protocol_header: encodeBytes(sealed.protocolHeader),
    pending_media: {
      ...pending,
      media_id: mediaId,
      ciphertext_b64: "",
    },
  };
  await replaceOutbox(next);
  await saveMessagePlaintext(env.id, plaintext).catch(() => undefined);
  return next;
}
