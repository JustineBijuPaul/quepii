# Frontend State Machine Matrix (Module 94)

## Ownership

| Domain | Source of truth | Derived / cache | Persistent |
| ------ | --------------- | --------------- | ---------- |
| Auth | Web `auth-state.ts` / Mobile session+bootstrap | route | SecureStore / session store |
| Boot | Mobile `bootstrap.ts` | href | — |
| Connection | Server `/v1/connection` | UI flags | — |
| Messages | Server sync + local merge `sync-state` | delivery labels | Outbox ciphertext only |
| Outbox | IndexedDB / SecureStore outbox | flush status | Ciphertext envelopes |
| WebSocket | Connection object + `ws-lifecycle` | presence/typing | — |
| Calls | `call-state.ts` + WebRTC controller | labels | — |
| App lock | `privacy-lock` / `app-lock` | shield UI | PIN hash local |
| Settings | Server + local lock config | — | local unlock PIN (web) |

## Auth (web)

States: `BOOTING → RESTORING_SESSION → UNAUTHENTICATED|AUTHENTICATED → …`

Transitions enforced via `AUTH_TRANSITIONS` / `canTransitionAuth` (`apps/web/src/lib/auth-state.ts`).

| From | Allowed to |
| ---- | ---------- |
| BOOTING | RESTORING_SESSION, UNAUTHENTICATED, AUTHENTICATED, ERROR |
| UNAUTHENTICATED | AUTHENTICATING, BOOTING, ERROR |
| AUTHENTICATING | AUTHENTICATED, UNAUTHENTICATED, ERROR, SESSION_EXPIRED |
| AUTHENTICATED | REFRESHING, LOGGING_OUT, SESSION_EXPIRED, SESSION_REVOKED, ERROR |
| REFRESHING | AUTHENTICATED, SESSION_EXPIRED, SESSION_REVOKED, UNAUTHENTICATED, ERROR |
| LOGGING_OUT | UNAUTHENTICATED |

Impossible example: `UNAUTHENTICATED → AUTHENTICATED` without `AUTHENTICATING` — **rejected** in test env.

## Message delivery

`UiDelivery`: sending → queued/retrying → sent → delivered → read; failed → retry.

`mergeDelivery` never regresses (unit tested).

## WebSocket

`WsClientState` + `nextWsState` + bounded backoff (`ws-lifecycle.ts`).

## Calls

`reduceCallState` — CONNECTED only via `connected` event (unit tested).

## Cleanup audited

| Resource | Cleanup |
| -------- | ------- |
| WebSocket | close on unmount + revoke |
| Call controller | `dispose()` on unmount |
| Object URLs | MediaViewer revoke |
| Sync debounce timer | cleared on unmount |
| Audio.Sound (mobile) | unloadAsync on unmount |

## Race mitigations

- Message idempotency key  
- Outbox single-flight flush  
- Auth refresh single-flight in api-client  
- Debounced WS sync (Modules 88–89)  

## Remaining risks

- Connection invite state machine not a single shared enum file across platforms  
- Some UI still uses local `useState` flags without central store  
