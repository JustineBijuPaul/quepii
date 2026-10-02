import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseReactionPayload,
  parseStickerKey,
  reactionsForMessage,
  stickerLabel,
} from "./sticker-assets.js";

test("stickerLabel maps known keys", () => {
  assert.equal(stickerLabel("heart"), "❤️");
  assert.ok(stickerLabel("unknown").length > 0);
});

test("parseStickerKey", () => {
  assert.equal(parseStickerKey(JSON.stringify({ sticker_key: "smile" })), "smile");
  assert.equal(parseStickerKey("hello"), null);
});

test("parseReactionPayload", () => {
  const r = parseReactionPayload(
    JSON.stringify({ reaction: "❤️", target_message_id: "m1", action: "add" }),
  );
  assert.equal(r?.reaction, "❤️");
  assert.equal(r?.action, "add");
});

test("reactionsForMessage aggregates and honors remove", () => {
  const msgs = [
    {
      message_id: "r1",
      created_at: "2026-01-01T00:00:00.000Z",
      message_type: "reaction",
      plaintext: JSON.stringify({
        reaction: "❤️",
        target_message_id: "t1",
        action: "add",
      }),
    },
    {
      message_id: "r2",
      created_at: "2026-01-01T00:01:00.000Z",
      message_type: "reaction",
      plaintext: JSON.stringify({
        reaction: "❤️",
        target_message_id: "t1",
        action: "remove",
      }),
    },
  ];
  const map = reactionsForMessage(msgs, "t1");
  assert.equal(map.has("❤️"), false);
});
