import assert from "node:assert/strict";
import { test } from "node:test";
import { stripJpegExif } from "./photo.js";

test("stripJpegExif removes the APP1 segment and keeps the image start", () => {
  const marker = new TextEncoder().encode("QUEPII_PHOTO_E2EE_SENTINEL_2026");
  const app1 = new Uint8Array(4 + marker.length);
  app1[0] = 0xff;
  app1[1] = 0xe1;
  app1[2] = 0x00;
  app1[3] = marker.length + 2;
  app1.set(marker, 4);
  const bytes = new Uint8Array([0xff, 0xd8, ...app1, 0xff, 0xd9]);
  const stripped = stripJpegExif(bytes);
  assert.equal(stripped[0], 0xff);
  assert.equal(stripped[1], 0xd8);
  assert.equal(new TextDecoder().decode(stripped).includes("QUEPII_PHOTO_E2EE_SENTINEL_2026"), false);
});
