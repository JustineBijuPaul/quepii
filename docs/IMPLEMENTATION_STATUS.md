# Quepii — Implementation Status

**Updated:** 2026-10-01  
**Scope focus:** Modules 01–10 (Foundation → Messaging)

## Current architecture

```text
quepii/
├── apps/api          Fastify + PostgreSQL + Redis + WebSocket
├── apps/web          Next.js client (auth, connect+QR, chat E2EE, devices, settings)
├── apps/mobile       React Native / Expo + SecureStore key material
├── apps/worker       Retention / deletion / snap expiry jobs
├── packages/*        types, validation, config, crypto (X3DH v1), protocol, api-client, shared, ui
├── database/migrations
├── infrastructure/
├── tests/ (+ apps/api/tests)
└── docs/             product + security normative specs
```

**Stack:** pnpm + Turborepo, Node 22 TypeScript, PostgreSQL 16, Redis 7, S3-compatible (MinIO).

---

# Module 01 — Foundation

**Status:** PERFECT (for current milestone)

### Completed
- Monorepo preserved (apps + packages + database + infra + CI)
- Shared types (`@quepii/types`) including User/Device/Session/Privacy/Security settings
- Runtime validation at trust boundaries (`@quepii/validation` + Zod)
- Stable API error contract `{ error: { code, message, requestId } }` with production detail stripping
- Rate-limit errors map to `RATE_LIMITED` / 429 (not 500)
- Request IDs via Fastify `genReqId` + `X-Request-ID`
- Structured logging; unhandled errors log name/message only (no secrets/bodies)

### Evidence
- `apps/api/src/shared/errors.ts`, `apps/api/src/main.ts`, `package.json`, `packages/types`

---

# Module 02 — Configuration

**Status:** PERFECT (for current milestone)

### Completed
- Central `loadConfig()` via `@quepii/config` (Zod, fail-closed)
- Auth-specific rate limit knobs: `AUTH_RATE_LIMIT_*` (raised for local test suites)
- `REQUIRE_EMAIL_VERIFICATION` (defaults on for staging/production)
- `.env.test` / `.env.test.example` for high test rate limits

### Evidence
- `packages/config/src/index.ts`, `.env.example`, `.env.test.example`

---

# Module 03 — Database & Data Integrity

**Status:** PERFECT (for Modules 01–10 scope)

### Completed
- PostgreSQL migration `001_initial_schema.sql` for users/sessions/devices/connections/messages/prekeys/security_events
- Unique constraints: email/username, refresh token hash, one active partner membership, device identity key
- One-time prekey consume uses `FOR UPDATE SKIP LOCKED`

### Tests
- `apps/api/tests/integration/database-integrity.test.ts`
- One-partner concurrency test

---

# Module 04 — Authentication

**Status:** PERFECT for milestone (email delivery deferred)

### Completed
- Register/login/refresh/logout/logout-all
- Device-bound JWT + hashed refresh rotation + reuse detection
- Login accepts `one_time_pre_keys` and persists them
- Revoked devices cannot refresh / call protected APIs

### Remaining
- Password reset API, out-of-band email transport, WebAuthn (OD-002/003)

---

# Module 05 — Account & Profile

**Status:** PERFECT (for milestone; profile media deferred)

### Completed
- GET/PATCH `/v1/me`, privacy/security/notification settings, account deletion

---

# Module 06 — Device Management

**Status:** NEEDS_PERFECTION

### Completed
- Distinct devices per installation; multi-device per user
- Registration at login + `POST /v1/devices`
- List devices with non-sensitive metadata + `is_current`
- Revoke: device status, sessions, push tokens, security event
- Auth middleware rejects non-active devices
- Web devices UI; mobile SecureStore device id binding

### Remaining
- `suspended` / soft-delete statuses in schema (today: `active|revoked`)
- Step-up reauth for revoke-all / security-sensitive device actions
- Full device verification UX (safety-number compare UI)

### Tests
- `devices-e2ee.test.ts` (revoke → refresh/send rejected)
- Auth device ownership tests

### Security risk
- Low residual: revoke does not wipe peer session caches on other devices (client must fail closed on crypto)

---

# Module 07 — Cryptographic Identity

**Status:** NEEDS_PERFECTION

### Completed
- Ed25519 identity (default) + X25519 agreement via Edwards→Montgomery
- Signed prekeys with verifiable Ed25519 signatures
- One-time prekey upload/consume
- Public bundle fetch authorized to self/partner only
- Private keys client-only (IndexedDB web / SecureStore mobile)
- Key inventory documented in `docs/MODULES_06_10.md`

### Remaining
- WebAuthn-wrapped / non-extractable Web Crypto storage (OD-003)
- libsignal identity format Gate 1
- Explicit key version rows beyond SPK rotate endpoint

### Tests
- `packages/crypto` identity + SPK verification + substitution rejection

---

# Module 08 — E2EE Session Management

**Status:** PARTIAL → **NEEDS_PERFECTION** (Quepii Session v1)

### Completed
- `X3DHSessionProtocol`: Signal X3DH + symmetric-key ratchet via `@noble/*`
- Explicit session states; replay counters; tamper fail-closed
- No plaintext fallback
- Initiator/responder chain role separation
- Replaces discarded random message-key chat path

### Remaining / Gate 1
- Full DH Double Ratchet via libsignal (CRYPTOGRAPHY_SPEC Gate 1)
- Persistent session store across web reloads (today: memory sessions + durable identity)
- Multi-device session fan-out authorization UX

### Tests
- Unit: round-trip, replay, tamper, key substitution
- Security: end-to-end ciphertext path with sentinel

---

# Module 09 — Couple Connection

**Status:** PERFECT for milestone

### Completed
- One-partner invariant (TX + `FOR UPDATE` + unique membership)
- Single-use hashed invite tokens with TTL
- Concurrent acceptance tested
- Disconnect clears `active_connection_id`
- QR encodes invite token JSON only (no secrets)
- `GET /v1/connection/devices` partner device directory

### Remaining
- Richer PENDING/DECLINED state machine beyond invite→connected (product polish)
- Reconnection crypto boundary UI messaging

### Tests
- Concurrency, invite reuse, disconnect, existing integration suite

---

# Module 10 — Messaging

**Status:** NEEDS_PERFECTION

### Completed
- Ciphertext-only API; client encrypt before send
- Authorization: active device + active connection + recipient scoping
- Idempotency via message_id
- Ciphertext size bounds on validation schema
- Sync returns envelopes without plaintext
- Web chat: partner device discovery → X3DH → encrypt/decrypt render
- Sentinel plaintext absent from API responses

### Remaining
- Full offline sync (Module 11)
- Delivery/read realtime (Module 25)
- Media types (Module 12+)

### Tests
- `devices-e2ee.test.ts` E2EE + IDOR + tamper/replay
- `auth-connection-messages.test.ts`

---

## Modules 06–10 status matrix

| Module | Area | Status | Evidence | Tests | Security Risk | Remaining Work |
| ------ | ---- | ------ | -------- | ----- | ------------- | -------------- |
| 06 | Device Management | NEEDS_PERFECTION | devices routes, auth middleware, web UI | security revoke | Low | suspended status, step-up reauth |
| 07 | Cryptographic Identity | NEEDS_PERFECTION | Ed25519+X3DH material, keystore | crypto unit | Medium until WebAuthn wrap | Gate 1 libsignal identity |
| 08 | E2EE Sessions | NEEDS_PERFECTION | X3DHSessionProtocol | crypto + e2ee security | Medium vs full DR | libsignal Gate 1, durable sessions |
| 09 | Couple Connection | PERFECT (milestone) | connections service + QR | concurrency + reuse | Low | richer state machine |
| 10 | Messaging | NEEDS_PERFECTION | messages service + web chat | e2ee + integration | Low for text E2EE | sync/realtime/media modules |

## Later modules (not in this change)

| Feature | Status |
|---------|--------|
| Message Synchronization (11) | NOT_STARTED |
| Media upload (12) | NOT_STARTED |
| libsignal full Double Ratchet | BLOCKED on Gate 1 library validation |
| Calls / Push / Snaps product APIs | NOT_STARTED |

## Open decisions

See `docs/OPEN_DECISIONS.md`. Relevant: OD-002, OD-003, OD-007, OD-006.

## Module docs

See `docs/MODULES_06_10.md` for lifecycles, key inventory, limitations.
