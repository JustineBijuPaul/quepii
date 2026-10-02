# Module 53 — Mobile Stickers & Reactions

**Status:** IMPLEMENTED (mobile) / PARTIAL (web reaction UI)  
**Updated:** 2026-10-02

## Audit findings

| Area | Before | After |
|------|--------|-------|
| Backend catalog | IMPLEMENTED | unchanged |
| Message types `sticker`/`reaction` | IMPLEMENTED | reused |
| Mobile send UI | NOT_IMPLEMENTED | StickerPicker + send via outbox |
| Mobile reactions | NOT_IMPLEMENTED | Long-press ReactionBar |
| Web sticker send | PARTIAL | unchanged |
| Web reaction UI | NOT_IMPLEMENTED | remaining gap |

## Architecture

```text
Picker / long-press
 → JSON payload {sticker_key} or {reaction,target_message_id,action}
 → existing E2EE encrypt
 → mobile outbox (Module 43)
 → sendMessage
```

Builtin glyphs: `src/lib/sticker-assets.ts` keyed by server `sticker_key`.

## Security

- No private content in sticker metadata.
- Reactions are ciphertext envelopes; couple isolation via existing message authz.
- Duplicate logical reactions reconciled client-side by add/remove events.

## Tests

`sticker-assets.test.ts` — parse, aggregate, remove.

## Remaining

- Web reaction UI; richer sticker assets beyond emoji glyphs.
- Server-side unique (user,message,emoji) constraint not added (reactions are opaque E2EE messages).
