/** Drop JPEG APP1 (EXIF) locally before encryption. */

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
