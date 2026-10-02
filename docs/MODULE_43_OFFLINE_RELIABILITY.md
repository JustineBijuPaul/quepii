# Module 43 — Offline Outbox & Message Delivery Reliability

**Status:** IMPLEMENTED (web) / PARTIAL (mobile native UI)  
**Updated:** 2026-10-02

## Root cause (prior BROKEN state)

`flushOutbox` existed in `apps/web/src/lib/offline-queue.ts` and was imported by `chat/page.tsx`, but **was never invoked** from:

- network online events
- application startup
- visibility / foreground
- WebSocket reconnect

Offline encrypted envelopes therefore remained stuck in IndexedDB until a manual path that did not exist.

## Implementation

### State machine

`QUEUED → SENDING → SENT` (removed from store)  
`SENDING → RETRY_WAIT → QUEUED-equivalent (RETRY_WAIT ready)`  
`SENDING → FAILED` (permanent / max attempts)  
Invalid: `DELIVERED/FAILED → QUEUED` blocked except explicit `requeueFailed`.

### Encryption boundary

Compose → encrypt locally → persist **ciphertext only** in `quepii-offline-v2` → network → server.  
Plaintext exists only in React memory for UI.

### Flush triggers (single-flight)

`apps/web/src/lib/outbox-controller.ts`:

- `online` event
- `visibilitychange` → visible
- startup (controller mount)
- 30s interval
- WebSocket `onopen` (chat page: sync then flush)
- after each local enqueue

### Idempotency

Client `message_id` = outbox `id` = `idempotency_key` on `api.sendMessage`.

### Ordering

Flush processes per `created_at` ascending within the single-flight loop.

## Files

| File | Role |
|------|------|
| `apps/web/src/lib/offline-queue.ts` | Outbox v2 + state machine + flush |
| `apps/web/src/lib/outbox-controller.ts` | Lifecycle wiring + single-flight API send |
| `apps/web/src/app/chat/page.tsx` | Enqueue-first send + UI delivery states |
| `apps/mobile/src/lib/offline-outbox.ts` | SecureStore-backed mobile outbox |
| `apps/mobile/src/screens/ChatScreen.ts` | Lifecycle resume hook |

## Tests

- `apps/web/src/lib/offline-queue.test.ts` — classify + backoff
- `apps/mobile/src/lib/offline-outbox.test.ts` — enqueue/flush/retry

## Remaining limitations

- Mobile chat UI is still a requirements stub; outbox library is ready.
- No fake-IndexedDB in CI for full web IDB integration tests in Node.
- Permanent FAILED requires manual “Try again” in UI.
