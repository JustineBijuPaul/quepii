import { decryptMedia, encryptMedia, encodePublicKey, decodePublicKey } from "@quepii/crypto";
import { api } from "./api";
import { mediaValidationMessage, validateMediaBytes, type MediaKind } from "./media-validate";

export type MediaUploadState =
  | "PREPARING"
  | "VALIDATING"
  | "ENCRYPTING"
  | "QUEUED"
  | "UPLOADING"
  | "SENT"
  | "FAILED"
  | "CANCELLED";

export type MediaUploadProgress = {
  state: MediaUploadState;
  mediaId?: string;
  error?: string;
};

/**
 * Client-side validate → encrypt → upload ciphertext → complete.
 * Media key stays local and must travel inside the E2EE message envelope.
 */
export async function encryptAndUploadMedia(
  plaintext: Uint8Array,
  kind: MediaKind,
  mediaType?: string,
  durationSeconds?: number,
  options?: {
    signal?: AbortSignal;
    onProgress?: (p: MediaUploadProgress) => void;
    skipValidate?: boolean;
  },
) {
  const report = (state: MediaUploadState, extra?: Partial<MediaUploadProgress>) => {
    options?.onProgress?.({ state, ...extra });
  };

  report("PREPARING");
  if (options?.signal?.aborted) {
    report("CANCELLED");
    throw new DOMException("Aborted", "AbortError");
  }

  if (!options?.skipValidate) {
    report("VALIDATING");
    const v = validateMediaBytes(plaintext, mediaType);
    if (!v.ok) {
      const msg = mediaValidationMessage(v.reason);
      report("FAILED", { error: msg });
      throw new Error(msg);
    }
    kind = v.kind;
    mediaType = v.mediaType;
  }

  report("ENCRYPTING");
  const sealed = encryptMedia(plaintext);
  return finishEncryptedUpload(sealed, kind, mediaType, durationSeconds, options);
}

async function finishEncryptedUpload(
  sealed: ReturnType<typeof encryptMedia>,
  kind: MediaKind,
  mediaType: string | undefined,
  durationSeconds: number | undefined,
  options?: {
    signal?: AbortSignal;
    onProgress?: (p: MediaUploadProgress) => void;
  },
) {
  const report = (state: MediaUploadState, extra?: Partial<MediaUploadProgress>) => {
    options?.onProgress?.({ state, ...extra });
  };
  if (options?.signal?.aborted) {
    report("CANCELLED");
    throw new DOMException("Aborted", "AbortError");
  }

  report("UPLOADING");
  const session = await api.createMediaUploadSession({
    kind,
    media_type: mediaType,
    encrypted_size: sealed.ciphertext.length,
    ciphertext_hash: encodePublicKey(sealed.ciphertextHash),
    encryption_version: 1,
    duration_seconds: durationSeconds,
  });
  if (options?.signal?.aborted) {
    report("CANCELLED");
    throw new DOMException("Aborted", "AbortError");
  }

  const uploaded = await api.uploadMediaContent(session.media_id, sealed.ciphertext);
  await api.completeMediaUpload({
    media_id: session.media_id,
    encrypted_size: uploaded.encrypted_size,
    ciphertext_hash: uploaded.ciphertext_hash,
  });
  report("SENT", { mediaId: session.media_id });
  return {
    mediaId: session.media_id,
    mediaKey: sealed.mediaKey,
    nonce: sealed.nonce,
    ciphertextHash: sealed.ciphertextHash,
  };
}

/** Upload audio that was already sealed on this device. */
export async function uploadEncryptedMedia(
  sealed: ReturnType<typeof encryptMedia>,
  kind: MediaKind,
  mediaType?: string,
  durationSeconds?: number,
) {
  return finishEncryptedUpload(sealed, kind, mediaType, durationSeconds);
}

/** Download ciphertext and decrypt locally — never expose storage credentials. */
export async function downloadAndDecryptMedia(
  mediaId: string,
  mediaKeyB64: string,
  nonceB64: string,
): Promise<Uint8Array> {
  const meta = await api.getMedia(mediaId);
  const token = typeof window !== "undefined"
    ? (await import("./session")).getAccessToken()
    : null;
  const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
  const res = await fetch(`${base}/v1/media/${mediaId}/content`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error("This file could not be opened securely.");
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  void meta;
  return decryptMedia(buf, decodePublicKey(mediaKeyB64), decodePublicKey(nonceB64));
}

export function revokeObjectUrl(url: string | null | undefined) {
  if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
}

export function bytesToObjectUrl(bytes: Uint8Array, mime: string): string {
  return URL.createObjectURL(new Blob([bytes.slice()], { type: mime }));
}
