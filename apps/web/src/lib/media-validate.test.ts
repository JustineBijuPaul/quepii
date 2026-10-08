import assert from "node:assert/strict";
import { test } from "node:test";
import { validateMediaBytes } from "./media-validate.js";

test("rejects empty and oversized", () => {
  assert.equal(validateMediaBytes(new Uint8Array(0)).ok, false);
  assert.equal(validateMediaBytes(new Uint8Array(26 * 1024 * 1024), "image/jpeg").ok, false);
});

test("accepts jpeg magic bytes", () => {
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const r = validateMediaBytes(bytes, "image/jpeg");
  assert.equal(r.ok, true);
});

test("rejects mime/magic mismatch", () => {
  const bytes = new Uint8Array([0x00, 0x01, 0x02, 0x03, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(validateMediaBytes(bytes, "image/jpeg").ok, false);
});

test("accepts an mp4 video container", () => {
  const bytes = new Uint8Array(16);
  bytes.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70], 0);
  const r = validateMediaBytes(bytes, "video/mp4");
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.kind, "video");
});

test("rejects a video mime that is not a container", () => {
  const r = validateMediaBytes(new Uint8Array(16), "video/mp4");
  assert.equal(r.ok, false);
});

test("accepts voice note mime", () => {
  const bytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
  const r = validateMediaBytes(bytes, "audio/webm");
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.kind, "voice_note");
});

test("rejects a voice mime that is not an audio container", () => {
  const r = validateMediaBytes(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]), "audio/webm");
  assert.equal(r.ok, false);
});

test("accepts MediaRecorder codec suffix", () => {
  const bytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
  const r = validateMediaBytes(bytes, "audio/webm;codecs=opus");
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.kind, "voice_note");
    assert.equal(r.mediaType, "audio/webm");
  }
});
