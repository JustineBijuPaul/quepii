/** Web media validation (aligned with mobile Module 51/63). */

export type MediaKind =
  | "image"
  | "video"
  | "document"
  | "file"
  | "voice_note"
  | "avatar"
  | "snap"
  | "thumbnail";

const MAX_BYTES = 25 * 1024 * 1024;
/** Matches API MEDIA_MAX_VOICE_BYTES. */
export const VOICE_MAX_BYTES = 10 * 1024 * 1024;
export const VOICE_MAX_SECONDS = 180;
/** Matches API MEDIA_MAX_VIDEO_BYTES. Whole-file encryption, not chunked. */
export const VIDEO_MAX_BYTES = 100 * 1024 * 1024;
export const VIDEO_MAX_SECONDS = 600;

const ALLOWED_MIME: Record<string, MediaKind> = {
  "image/jpeg": "image",
  "image/png": "image",
  "image/webp": "image",
  "image/gif": "image",
  "video/mp4": "video",
  "video/webm": "video",
  "video/quicktime": "video",
  "application/pdf": "document",
  "audio/mp4": "voice_note",
  "audio/m4a": "voice_note",
  "audio/aac": "voice_note",
  "audio/mpeg": "voice_note",
  "audio/webm": "voice_note",
  "audio/ogg": "voice_note",
  "audio/x-m4a": "voice_note",
};

function looksLikeAudio(bytes: Uint8Array, mediaType: string): boolean {
  if (bytes.byteLength < 4) return false;
  const ebml = bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  const ogg =
    bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53;
  const id3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
  const mp3 = bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0;
  const ftyp =
    bytes.byteLength >= 8 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70;
  if (mediaType === "audio/webm") return ebml;
  if (mediaType === "audio/ogg") return ogg;
  if (mediaType === "audio/mpeg") return id3 || mp3;
  if (mediaType === "audio/mp4" || mediaType === "audio/m4a" || mediaType === "audio/x-m4a" || mediaType === "audio/aac") {
    return ftyp || mp3;
  }
  return ebml || ogg || id3 || mp3 || ftyp;
}

function looksLikeVideo(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12) return false;
  const ebml = bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  const ftyp =
    bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
  return ebml || ftyp;
}

export function validateMediaBytes(
  bytes: Uint8Array,
  mime?: string | null,
): { ok: true; kind: MediaKind; mediaType: string } | { ok: false; reason: string } {
  if (bytes.byteLength === 0) return { ok: false, reason: "empty" };
  const mediaType = (mime || "application/octet-stream").split(";")[0]!.trim().toLowerCase();
  const kind = ALLOWED_MIME[mediaType];
  if (!kind) return { ok: false, reason: "unsupported" };
  if (kind === "video") {
    if (bytes.byteLength > VIDEO_MAX_BYTES) return { ok: false, reason: "video_too_large" };
    if (!looksLikeVideo(bytes)) return { ok: false, reason: "magic_mismatch" };
    return { ok: true, kind, mediaType };
  }
  if (bytes.byteLength > MAX_BYTES) return { ok: false, reason: "too_large" };
  if (kind === "voice_note") {
    if (bytes.byteLength > VOICE_MAX_BYTES) return { ok: false, reason: "too_large" };
    if (!looksLikeAudio(bytes, mediaType)) return { ok: false, reason: "magic_mismatch" };
  }
  if (kind === "image" && bytes.byteLength > 20 * 1024 * 1024) return { ok: false, reason: "too_large" };
  if (kind === "image" && bytes.byteLength >= 12) {
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
    const isGif = bytes[0] === 0x47 && bytes[1] === 0x49;
    const isWebp = bytes[0] === 0x52 && bytes[8] === 0x57;
    if (!isJpeg && !isPng && !isGif && !isWebp) {
      return { ok: false, reason: "magic_mismatch" };
    }
  }
  return { ok: true, kind, mediaType };
}

export function mediaValidationMessage(reason: string): string {
  switch (reason) {
    case "empty":
      return "That file is empty.";
    case "too_large":
      return "That file is too large (max 25 MB).";
    case "video_too_large":
      return "That video is too large (max 100 MB).";
    case "video_too_long":
      return "Videos can be up to 10 minutes.";
    case "magic_mismatch":
      return "That file doesn't look like a supported image, video, or voice note.";
    case "too_long":
      return "Voice notes can be up to 3 minutes.";
    case "unsupported":
      return "That file type isn't supported.";
    default:
      return "That file couldn't be used.";
  }
}
