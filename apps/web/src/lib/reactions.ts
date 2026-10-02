/** Web reaction helpers (aligned with mobile Module 53). */

export const REACTION_EMOJIS = ["❤️", "😂", "😍", "👍", "😢", "🔥"] as const;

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

export function reactionsForMessage(
  messages: Array<{
    message_id: string;
    plaintext?: string;
    message_type?: string;
    created_at?: string;
  }>,
  targetId: string,
): Map<string, number> {
  const counts = new Map<string, number>();
  const sorted = [...messages].sort((a, b) =>
    String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")),
  );
  for (const m of sorted) {
    if (!m.plaintext) continue;
    const r = parseReactionPayload(m.plaintext);
    if (!r || r.target_message_id !== targetId) continue;
    if (m.message_type && m.message_type !== "reaction") continue;
    // Heuristic: reaction payloads without message_type still count
    if (r.action === "remove") counts.delete(r.reaction);
    else counts.set(r.reaction, (counts.get(r.reaction) ?? 0) + 1);
  }
  return counts;
}
