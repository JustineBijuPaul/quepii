# Module 44 — Durable E2EE Session Storage

**Status:** IMPLEMENTED (web IndexedDB + mobile SecureStore)  
**Updated:** 2026-10-02

## Prior state

Clients used `MemorySessionStore` from `@quepii/crypto`. App restart / tab reload dropped ratchet state while identity keys in IndexedDB survived — sessions had to be re-established and decrypt continuity broke.

## Persisted data

Opaque `Uint8Array` session records produced by `X3DHSessionProtocol` (`saveSession` / `loadSession`).  
**Not** persisted: plaintext messages, attachments, or server-side session secrets.

## Architecture

### Web

`IndexedDbSessionStore` (`apps/web/src/lib/session-store.ts`) → IndexedDB `quepii-sessions-v1`.  
Wired in `apps/web/src/lib/keystore.ts` instead of `MemorySessionStore`.  
Same origin trust boundary as device keys. XSS remains a browser threat (OD-003 WebAuthn wrap deferred).

### Mobile

`SecureSessionStore` (`apps/mobile/src/lib/session-store.ts`) → expo-secure-store (Keystore / Keychain).

## Lifecycle

| Event | Behavior |
|-------|----------|
| create/update | `saveSession` memory + atomic IDB/SecureStore put |
| load | hydrate on construct; `loadSession` awaits ready |
| logout | `wipeSessionStore` / `wipeAll` + `wipeDeviceKeys` |
| device revoke | same wipe path via `clearLocalClientState` |

## Crash safety

Single-key `put` replace per remote device id (no partial multi-key records). Corrupt/missing load returns null → protocol surfaces `SESSION_INVALID` rather than silently inventing a new unrelated session.

## Tests / remaining

- Crypto package still unit-tests `MemorySessionStore` for protocol correctness.
- Web IDB restore across process requires browser/E2E (Node has no IndexedDB by default).
- Account isolation relies on logout wipe before next login.
