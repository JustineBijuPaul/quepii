import { decodePublicKey } from "@quepii/crypto";
import { api } from "./api";
import { encodeBytes, getMessagingProtocol } from "./keystore";
import { uploadEncryptedMedia } from "./media";
import { replaceOutboxMobile, type MobileQueuedEnvelope } from "./offline-outbox";
import { deleteVoiceCiphertext, readVoiceCiphertext } from "./voice-file";

export async function prepareQueuedVoice(env: MobileQueuedEnvelope): Promise<MobileQueuedEnvelope> {
  const pending = env.pending_media;
  if (!pending || (env.ciphertext && pending.media_id)) return env;

  let mediaId = pending.media_id;
  if (!mediaId) {
    const ciphertext = await readVoiceCiphertext(pending.file_path);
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
    await replaceOutboxMobile({
      ...env,
      pending_media: { ...pending, media_id: mediaId },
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

  const next: MobileQueuedEnvelope = {
    ...env,
    ciphertext: encodeBytes(sealed.ciphertext),
    protocol_header: encodeBytes(sealed.protocolHeader),
    pending_media: { ...pending, media_id: mediaId },
  };
  await replaceOutboxMobile(next);
  return next;
}

export async function dropVoiceFile(env: MobileQueuedEnvelope): Promise<void> {
  await deleteVoiceCiphertext(env.pending_media?.file_path);
}
