# Modules 21–25 — Web/Mobile Security, Offline, Blocking, Realtime

**Updated:** 2026-10-01

## 21 Web Security

- CSP + HSTS (prod) + COOP/CORP + frame deny + no-store Cache-Control (`apps/web/next.config.ts`)
- Open-redirect middleware (`safeInternalPath`)
- No `dangerouslySetInnerHTML` in app code
- WS auth prefers `Sec-WebSocket-Protocol: bearer.<token>` or first-message `auth` (query token legacy only)
- Bearer tokens remain in `sessionStorage` (documented limitation vs HttpOnly cookies)
- Logout wipes tokens + IndexedDB keys + offline outbox

## 22 Mobile Security

- SecureStore / Keychain wrapper (`ExpoKeychainSecureStore`)
- PIN hashed before SecureStore
- `usesCleartextTraffic: false`, `allowBackup: false`
- Deep-link allowlist (`parseSafeDeepLink`)
- Certificate pinning deferred (needs rotation ops) — TLS verification remains on

## 23 Local Storage & Offline

- Offline outbox stores **ciphertext envelopes only** (`apps/web/src/lib/offline-queue.ts`)
- Flush on `online` + restart; idempotency via client `message_id`
- Crypto keys in IndexedDB (web) / SecureStore (mobile); wipe on logout
- Not forensic secure erase (platform limitation)

## 24 Blocking & Reporting

- `POST/GET/DELETE /v1/blocks` — partner-only; disconnects + ends calls + blocks re-invite
- Distinct from disconnect: block is durable; unblock does not auto-reconnect
- Enforcement on messages, calls, presence, invite redeem, typing
- `POST /v1/reports` — categories only; partner-scoped; no auto plaintext upload; rate limited

## 25 Realtime

- Single `/v1/ws` transport
- Redis pub/sub fan-out (`quepii:ws:fanout`) for multi-instance
- Event envelopes include `event_id`
- Heartbeat via client `ping` / server `pong`
- Per-user WS rate limit (40/s)
- Device revoke closes sockets (`4001`)
- `message.new` / `message.delivered` / `message.read` via `wsEnvelope`
- Graceful hub stop on SIGTERM

## Sentinel

`QUEPII_LOCAL_PRIVATE_SENTINEL_21_25_12345` must not appear in push/logs as plaintext policy checks (used in blocked-send ciphertext path only).
