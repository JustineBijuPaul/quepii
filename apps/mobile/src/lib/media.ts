/**
 * Module 51 — Client-side media encrypt → upload ciphertext.
 */

import { encryptMedia, encodePublicKey, decryptMedia } from "@quepii/crypto";
import { api } from "./api";
import { API_URL } from "./config";
import { getAccessToken } from "./session";
import { validateMediaBytes, type MediaKind } from "./media-validate";

export { validateMediaBytes, type MediaKind };

export async function encryptAndUploadMedia(
  plaintext: Uint8Array,
  kind: MediaKind,
  mediaType?: string,
  durationSeconds?: number,
  signal?: { cancelled: boolean },
) {
  if (signal?.cancelled) throw new Error("CANCELLED");
  const sealed = encryptMedia(plaintext);
  if (signal?.cancelled) throw new Error("CANCELLED");
  const session = await api.createMediaUploadSession({
    kind,
    media_type: mediaType,
    encrypted_size: sealed.ciphertext.length,
    ciphertext_hash: encodePublicKey(sealed.ciphertextHash),
    encryption_version: 1,
    duration_seconds: durationSeconds,
  });
  if (signal?.cancelled) throw new Error("CANCELLED");
  const uploaded = await api.uploadMediaContent(session.media_id, sealed.ciphertext);
  if (signal?.cancelled) throw new Error("CANCELLED");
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

export async function uploadEncryptedMedia(
  sealed: {
    ciphertext: Uint8Array;
    mediaKey: Uint8Array;
    nonce: Uint8Array;
    ciphertextHash: Uint8Array;
  },
  kind: MediaKind,
  mediaType?: string,
  durationSeconds?: number,
) {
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
  return { mediaId: session.media_id };
}

export async function downloadAndDecryptMedia(
  mediaId: string,
  mediaKey: Uint8Array,
  nonce: Uint8Array,
): Promise<Uint8Array> {
  await api.getMedia(mediaId);
  const access = await getAccessToken();
  const res = await fetch(`${API_URL}/v1/media/${mediaId}/content`, {
    headers: access ? { Authorization: `Bearer ${access}` } : {},
  });
  if (!res.ok) throw new Error(`Media download failed (${res.status})`);
  const buf = new Uint8Array(await res.arrayBuffer());
  return decryptMedia(buf, mediaKey, nonce);
}
