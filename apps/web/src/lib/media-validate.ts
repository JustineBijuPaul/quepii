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

export function validateMediaBytes(
  bytes: Uint8Array,
  mime?: string | null,
): { ok: true; kind: MediaKind; mediaType: string } | { ok: false; reason: string } {
  if (bytes.byteLength === 0) return { ok: false, reason: "empty" };
  if (bytes.byteLength > MAX_BYTES) return { ok: false, reason: "too_large" };
  // MediaRecorder reports "audio/webm;codecs=opus". Match the base type only.
  const mediaType = (mime || "application/octet-stream").split(";")[0]!.trim().toLowerCase();
  const kind = ALLOWED_MIME[mediaType];
  if (!kind) return { ok: false, reason: "unsupported" };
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
    case "magic_mismatch":
      return "That file doesn't look like a supported image.";
    case "unsupported":
      return "That file type isn't supported.";
    default:
      return "That file couldn't be used.";
  }
}
