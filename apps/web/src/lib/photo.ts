/** Drop JPEG APP1 (EXIF) locally. The pixels stay; GPS and camera tags do not. */

export const PHOTO_MAX_EDGE = 2048;
export const PHOTO_MAX_PIXELS = 24_000_000;

export function stripJpegExif(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const chunks: Uint8Array[] = [bytes.slice(0, 2)];
  let i = 2;
  while (i + 3 < bytes.length) {
    if (bytes[i] !== 0xff) {
      chunks.push(bytes.slice(i));
      break;
    }
    const marker = bytes[i + 1]!;
    if (marker === 0xda || marker === 0xd9) {
      chunks.push(bytes.slice(i));
      break;
    }
    const len = (bytes[i + 2]! << 8) | bytes[i + 3]!;
    if (len < 2 || i + 2 + len > bytes.length) {
      chunks.push(bytes.slice(i));
      break;
    }
    if (marker !== 0xe1) chunks.push(bytes.slice(i, i + 2 + len));
    i += 2 + len;
  }
  const size = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

const localUrls = new Map<string, string>();

export function rememberLocalPhoto(messageId: string, url: string) {
  const prev = localUrls.get(messageId);
  if (prev && prev !== url) URL.revokeObjectURL(prev);
  localUrls.set(messageId, url);
}

export function localPhotoUrl(messageId: string): string | null {
  return localUrls.get(messageId) ?? null;
}

/**
 * Resize, bake orientation, and re-encode as JPEG so EXIF never leaves the browser.
 * Non-images are returned unchanged.
 */
export async function preparePhotoFile(file: File): Promise<{ bytes: Uint8Array; mime: string; image: boolean }> {
  const raw = new Uint8Array(await file.arrayBuffer());
  const mime = (file.type || "application/octet-stream").split(";")[0]!.toLowerCase();
  if (!mime.startsWith("image/")) return { bytes: raw, mime, image: false };
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    if (
      bitmap.width > 12000 ||
      bitmap.height > 12000 ||
      bitmap.width * bitmap.height > PHOTO_MAX_PIXELS
    ) {
      throw new Error("That photo is too large to open.");
    }
    const scale = Math.min(1, PHOTO_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This photo could not be prepared.");
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("This photo could not be prepared."))), "image/jpeg", 0.82);
    });
    const encoded = new Uint8Array(await blob.arrayBuffer());
    return { bytes: stripJpegExif(encoded), mime: "image/jpeg", image: true };
  } finally {
    bitmap.close();
  }
}
