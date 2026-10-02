# Module 74 — Reactions / Voice / Media API Completion

## Status

| Area | Status |
|------|--------|
| Media upload/download E2EE pipeline | **IMPLEMENTED** (prior + IDOR tests extended) |
| Voice notes API + web/mobile capture | **IMPLEMENTED** |
| Mobile voice playback polish | **PARTIAL** |
| Reactions as E2EE message type | **IMPLEMENTED** |
| Dedicated reactions REST + DB uniqueness | **N/A** (ciphertext-opaque; client aggregation) |
| Offline media blob outbox | **PARTIAL** (envelope outbox exists; blob upload still online-first) |
| Cross-platform media E2E matrix | **NOT VERIFIED** on physical devices |

## Canonical media flow (unchanged)

```text
Validate → Encrypt locally → Upload ciphertext → Complete → Message + outbox → Partner download → Decrypt
```

Server never receives plaintext media/voice.

## Reactions

Reactions are `message_type: 'reaction'` envelopes under conversation membership checks. Server cannot dedupe by emoji without breaking E2EE. Client aggregators: `apps/web/src/lib/reactions.ts`, mobile sticker-assets.

## Evidence

- `apps/api/src/modules/media/service.ts` (owner-only delete; IDOR)
- `apps/api/tests/security/modules-73-77.test.ts` (PUT/complete IDOR)
- Existing `sync-media-snaps.test.ts` (partner/stranger media + reaction send)
