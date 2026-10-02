# Local Storage Architecture

## Classification

| Store | Contents | Sensitivity |
|-------|----------|-------------|
| sessionStorage | access/refresh tokens, lock UX | secret |
| IndexedDB `quepii-crypto-v1` | device private keys | cryptographic |
| IndexedDB `quepii-sessions-v1` | E2EE ratchet session records | cryptographic |
| IndexedDB `quepii-offline-v2` | encrypted outbox envelopes | encrypted-sensitive |
| IndexedDB `quepii-sync-v1` | pagination cursors | sensitive |
| SecureStore (mobile) | keys, tokens, sessions, outbox, PIN hash | cryptographic/secret |

Machine-readable inventory: `apps/web/src/lib/storage-inventory.ts`.  
Module docs: `MODULE_46_LOCAL_STORAGE_SECURITY.md`.

## Offline queue

Compose → encrypt → queue ciphertext (`QUEUED`) → single-flight flush → send with idempotency key → remove.

Plaintext message bodies are not persisted in the outbox.

Flush triggers: online, visibility, startup, interval, WebSocket reconnect (`outbox-controller.ts`).
