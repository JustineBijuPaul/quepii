/**
 * Module 73 — encrypted avatar upload (ciphertext only; key stays on device).
 */
import { encryptMedia, encodePublicKey } from "@quepii/crypto";
import { api } from "./api";
import { mediaValidationMessage, validateMediaBytes } from "./media-validate";

const AVATAR_KEY_PREFIX = "quepii.avatar.key.";

export function storeAvatarKey(
  mediaId: string,
  material: { mediaKey: Uint8Array; nonce: Uint8Array },
) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(
    `${AVATAR_KEY_PREFIX}${mediaId}`,
    JSON.stringify({
      mediaKey: encodePublicKey(material.mediaKey),
      nonce: encodePublicKey(material.nonce),
    }),
  );
}

export function loadAvatarKey(mediaId: string): { mediaKey: string; nonce: string } | null {
  if (typeof localStorage === "undefined") return null;
  const raw = localStorage.getItem(`${AVATAR_KEY_PREFIX}${mediaId}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as { mediaKey: string; nonce: string };
  } catch {
    return null;
  }
}

export async function uploadEncryptedAvatar(
  plaintext: Uint8Array,
  mediaType?: string,
  options?: { signal?: AbortSignal; onProgress?: (state: string) => void },
) {
  options?.onProgress?.("VALIDATING");
  const v = validateMediaBytes(plaintext, mediaType);
  if (!v.ok || v.kind !== "image") {
    throw new Error(
      v.ok ? "Avatar must be an image." : mediaValidationMessage(v.reason),
    );
  }
  if (plaintext.byteLength > 4 * 1024 * 1024) {
    throw new Error("Avatar image is too large (max 4 MB before encryption).");
  }
  if (options?.signal?.aborted) throw new DOMException("Aborted", "AbortError");

  options?.onProgress?.("ENCRYPTING");
  const sealed = encryptMedia(plaintext);

  options?.onProgress?.("UPLOADING");
  const session = await api.createAvatarUploadSession({
    media_type: v.mediaType,
    encrypted_size: sealed.ciphertext.length,
    ciphertext_hash: encodePublicKey(sealed.ciphertextHash),
    encryption_version: 1,
  });
  if (options?.signal?.aborted) throw new DOMException("Aborted", "AbortError");

  const uploaded = await api.uploadAvatarContent(session.media_id, sealed.ciphertext);
  const result = await api.completeAvatarUpload({
    media_id: session.media_id,
    encrypted_size: uploaded.encrypted_size,
    ciphertext_hash: uploaded.ciphertext_hash,
  });

  storeAvatarKey(session.media_id, {
    mediaKey: sealed.mediaKey,
    nonce: sealed.nonce,
  });
  options?.onProgress?.("SENT");
  return {
    mediaId: result.profile_photo.media_id,
    mediaKey: sealed.mediaKey,
    nonce: sealed.nonce,
  };
}
