import { encryptMedia, encodePublicKey } from "@quepii/crypto";
import { api } from "./api";

/**
 * Client-side media encrypt → upload ciphertext → complete.
 * Media key stays local and must be sent inside the E2EE message envelope.
 */
export async function encryptAndUploadMedia(
  plaintext: Uint8Array,
  kind: "image" | "video" | "document" | "file" | "voice_note" | "snap" | "thumbnail",
  mediaType?: string,
  durationSeconds?: number,
) {
  const sealed = encryptMedia(plaintext);
  const session = await api.createMediaUploadSession({
    kind,
    media_type: mediaType,
    encrypted_size: sealed.ciphertext.length,
    ciphertext_hash: encodePublicKey(sealed.ciphertextHash),
    encryption_version: 1,
    duration_seconds: durationSeconds,
  });
  const uploaded = await api.uploadMediaContent(session.media_id, sealed.ciphertext);
  await api.completeMediaUpload({
    media_id: session.media_id,
    encrypted_size: uploaded.encrypted_size,
    ciphertext_hash: uploaded.ciphertext_hash,
  });
  return {
    mediaId: session.media_id,
    mediaKey: sealed.mediaKey,
    nonce: sealed.nonce,
    ciphertextHash: sealed.ciphertextHash,
  };
}
