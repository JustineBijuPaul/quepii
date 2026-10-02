/**
 * Builtin sticker asset map — opaque sticker_key → local glyph (Module 53).
 * Server catalogs keys only; rendering stays on-device.
 */

export const STICKER_GLYPHS: Record<string, string> = {
  heart: "❤️",
  smile: "😊",
  thumbs_up: "👍",
  sparkle: "✨",
  wave: "👋",
};

export const REACTION_EMOJIS = ["❤️", "😂", "😍", "👍", "😢", "🔥"] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

export function stickerLabel(key: string): string {
  return STICKER_GLYPHS[key] ?? "💬";
}

export function stickerA11yLabel(key: string): string {
  return `Sticker ${key.replace(/_/g, " ")}`;
}

export type ReactionPayload = {
  reaction: string;
  target_message_id: string;
  action: "add" | "remove";
};

export function parseReactionPayload(plaintext: string): ReactionPayload | null {
  try {
    const parsed = JSON.parse(plaintext) as Partial<ReactionPayload>;
    if (
      typeof parsed.reaction === "string" &&
      typeof parsed.target_message_id === "string" &&
      (parsed.action === "add" || parsed.action === "remove")
    ) {
      return parsed as ReactionPayload;
    }
  } catch {
    /* not a reaction */
  }
  return null;
}

export function parseStickerKey(plaintext: string): string | null {
  try {
    const parsed = JSON.parse(plaintext) as { sticker_key?: string };
    return parsed.sticker_key ?? null;
  } catch {
    return null;
  }
}

/** Aggregate reactions by emoji from message list (target refs). */
export function reactionsForMessage(
  messages: Array<{ message_id: string; plaintext?: string; message_type?: string }>,
  targetId: string,
): Map<string, number> {
  const counts = new Map<string, number>();
  const removed = new Set<string>();
  // Process oldest→newest so remove wins when later
  const sorted = [...messages].sort((a, b) => {
    const at = "created_at" in a ? String((a as { created_at?: string }).created_at ?? "") : "";
    const bt = "created_at" in b ? String((b as { created_at?: string }).created_at ?? "") : "";
    return at.localeCompare(bt);
  });
  for (const m of sorted) {
    if (m.message_type !== "reaction" || !m.plaintext) continue;
    const r = parseReactionPayload(m.plaintext);
    if (!r || r.target_message_id !== targetId) continue;
    const key = r.reaction;
    if (r.action === "remove") {
      removed.add(`${key}`);
      counts.delete(key);
    } else {
      removed.delete(key);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}
