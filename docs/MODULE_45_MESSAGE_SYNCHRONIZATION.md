# Module 45 — Message Synchronization & Recovery

**Status:** IMPLEMENTED (web client reconciliation)  
**Updated:** 2026-10-02

## Server model (authoritative)

`GET /v1/conversations/:id/messages` returns newest-first pages.  
Cursor means “older than” `(server_received_at, id)` — **not** “newer since”.

Therefore reconnect recovery is:

```text
WebSocket reconnect → auth → sync latest page (no cursor) → upsert by message_id → flush outbox
```

Older history uses persisted `next_cursor` in IndexedDB `quepii-sync-v1`.

## Client helpers

| File | Role |
|------|------|
| `apps/web/src/lib/sync-state.ts` | cursors, `mergeDelivery`, `upsertByMessageId` |
| `apps/web/src/lib/chat-sync.ts` | decrypt + syncLatest / syncOlder |
| `apps/web/src/app/chat/page.tsx` | WS `message.new` → refresh; reconnect order |

## Reconciliation rules

- Stable id: `message_id` (client UUID = server id via idempotency).
- Duplicate HTTP + WS + outbox ack → one UI row via upsert.
- Delivery rank: never regress `read` → `sent` / `delivered` → `sent`.
- Cursor advances only after a successful older-page apply (`saveSyncCursor` after batch).

## UI

- Syncing indicator via `AsyncStateView`
- Empty conversation copy
- Load older messages control
- Offline banner (Module 47)

## Tests

`apps/web/src/lib/sync-state.test.ts` — merge + upsert.

## Remaining

- Multi-device live E2E not automated in this change set.
- Global `/v1/sync` available but chat uses conversation-scoped sync.
