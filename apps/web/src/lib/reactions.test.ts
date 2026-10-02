import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseReactionPayload,
  parseStickerKey,
  reactionsForMessage,
} from "./reactions.js";

test("parseReactionPayload", () => {
  const r = parseReactionPayload(
    JSON.stringify({ reaction: "❤️", target_message_id: "m1", action: "add" }),
  );
  assert.equal(r?.reaction, "❤️");
  assert.equal(r?.action, "add");
});

test("reactionsForMessage honors remove", () => {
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
  assert.equal(reactionsForMessage(msgs, "t1").has("❤️"), false);
});

test("parseStickerKey", () => {
  assert.equal(parseStickerKey(JSON.stringify({ sticker_key: "heart" })), "heart");
});
