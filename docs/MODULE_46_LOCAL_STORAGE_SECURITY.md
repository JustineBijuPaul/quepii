# Module 46 — Local Storage Security & Lifecycle

**Status:** IMPLEMENTED (inventory + logout wipe paths)  
**Updated:** 2026-10-02

## Inventory (web)

Authoritative machine-readable list: `apps/web/src/lib/storage-inventory.ts`.

| Data | Location | Class | Deletion |
|------|----------|-------|----------|
| Access/refresh tokens | sessionStorage | SECRET | logout / tab end |
| Device private keys | IDB `quepii-crypto-v1` | SECRET | `wipeDeviceKeys` |
| E2EE sessions | IDB `quepii-sessions-v1` | SECRET | `wipeSessionStore` |
| Outbox ciphertext | IDB `quepii-offline-v2` | ENCRYPTED | flush / `clearOutbox` |
| Sync cursors | IDB `quepii-sync-v1` | SENSITIVE | `clearSyncState` |
| Decrypted bodies | React memory | EPHEMERAL | unmount / logout |

Legacy `quepii-offline-v1` is deleted on `clearOutbox`.

## Mobile

| Data | Location | Class |
|------|----------|-------|
| Tokens / private keys | SecureStore (Keychain/Keystore) | SECRET |
| Session records | SecureStore `quepii.session.v1.*` | SECRET |
| Outbox | SecureStore `quepii.outbox.v1` | ENCRYPTED |

## Logout / account switch

`clearLocalClientState()` (web) clears session tokens, device keys, sessions, outbox, sync cursors.  
`clearMobileLocalState()` (mobile) clears tokens, outbox, sessions.

## Invariants

- Outbox must never contain `plaintext` / `body` fields (`assertOutboxCiphertextOnly`).
- No plaintext message persistence in IDB/AsyncStorage/files.
- Crash/debug: user-facing errors strip Axios/HTTP internals (Module 47).

## Remaining

- Media temp file TTL on mobile not fully productized (upload path uses encrypted blobs).
- WebAuthn wrapping of IDB secrets deferred (OD-003).
