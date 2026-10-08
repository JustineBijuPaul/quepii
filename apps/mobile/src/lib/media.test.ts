import assert from "node:assert/strict";
import { test } from "node:test";
import { validateMediaBytes } from "./media-validate.js";

test("rejects empty and oversized", () => {
  assert.equal(validateMediaBytes(new Uint8Array(0), "image/jpeg").ok, false);
  const huge = new Uint8Array(26 * 1024 * 1024);
  huge[0] = 0xff;
  huge[1] = 0xd8;
  assert.equal(validateMediaBytes(huge, "image/jpeg").ok, false);
});

test("accepts jpeg magic bytes", () => {
  const bytes = new Uint8Array(64);
  bytes[0] = 0xff;
  bytes[1] = 0xd8;
  const r = validateMediaBytes(bytes, "image/jpeg");
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.kind, "image");
});

test("rejects unsupported mime", () => {
  const bytes = new Uint8Array(16);
  assert.equal(validateMediaBytes(bytes, "application/x-msdownload").ok, false);
});

test("accepts voice note mime", () => {
  const bytes = new Uint8Array(32);
  bytes.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70], 0);
  const r = validateMediaBytes(bytes, "audio/m4a");
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.kind, "voice_note");
});
