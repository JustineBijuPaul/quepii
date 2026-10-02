/**
 * Module 73 — encrypted avatar upload for mobile.
 */
import * as SecureStore from "expo-secure-store";
import { encryptMedia, encodePublicKey } from "@quepii/crypto";
import { api } from "./api";
import { mediaValidationMessage, validateMediaBytes } from "./media-validate";

const keyName = (mediaId: string) => `quepii.avatar.${mediaId}`;

export async function storeAvatarKey(
  mediaId: string,
  material: { mediaKey: Uint8Array; nonce: Uint8Array },
) {
  await SecureStore.setItemAsync(
    keyName(mediaId),
    JSON.stringify({
      mediaKey: encodePublicKey(material.mediaKey),
      nonce: encodePublicKey(material.nonce),
    }),
  );
}

export async function uploadEncryptedAvatar(
  plaintext: Uint8Array,
  mediaType?: string,
) {
  const v = validateMediaBytes(plaintext, mediaType);
  if (!v.ok || v.kind !== "image") {
    throw new Error(v.ok ? "Avatar must be an image." : mediaValidationMessage(v.reason));
  }
  if (plaintext.byteLength > 4 * 1024 * 1024) {
    throw new Error("Avatar image is too large (max 4 MB before encryption).");
  }
  const sealed = encryptMedia(plaintext);
  const session = await api.createAvatarUploadSession({
    media_type: v.mediaType,
    encrypted_size: sealed.ciphertext.length,
    ciphertext_hash: encodePublicKey(sealed.ciphertextHash),
    encryption_version: 1,
  });
  const uploaded = await api.uploadAvatarContent(session.media_id, sealed.ciphertext);
  const result = await api.completeAvatarUpload({
    media_id: session.media_id,
    encrypted_size: uploaded.encrypted_size,
    ciphertext_hash: uploaded.ciphertext_hash,
  });
  await storeAvatarKey(session.media_id, {
    mediaKey: sealed.mediaKey,
    nonce: sealed.nonce,
  });
  return { mediaId: result.profile_photo.media_id };
}
