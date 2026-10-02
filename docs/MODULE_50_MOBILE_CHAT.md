# Module 50 — Mobile Chat Experience

**Status:** IMPLEMENTED  
**Updated:** 2026-10-02

## Architecture

`app/chat.tsx` integrates:

| Concern | Module / lib |
|---------|----------------|
| E2EE | `keystore` + `SecureSessionStore` (44) |
| Outbox | `offline-outbox` + `outbox-controller` (43) |
| Sync | `chat-sync` + `sync-state` (45) |
| Failure UX | `AsyncStateBanner` + `user-facing-error` (47) |
| Realtime | WebSocket reconnect → sync → flush |

## Send path

plaintext → encrypt → enqueue ciphertext → flush → idempotent API

## UI

- FlatList (inverted) with older-page load on end reach
- Delivery labels: Sending / Queued / Retrying / Failed / Sent / Delivered
- Offline banner; typing + presence when available
- Manual retry for FAILED

## Tests

`sync-state.test.ts`, outbox tests; device E2E NOT VERIFIED in CI.

## Limitations

- Sticker picker UI not ported (API ready).
- Read receipts ack on open is best-effort via sync merge ranks.
