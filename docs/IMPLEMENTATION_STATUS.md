# Quepii — Implementation Status

**Updated:** 2026-10-01  
**Scope focus:** Modules 01–05 (Foundation → Account & Profile)

## Current architecture

```text
quepii/
├── apps/api          Fastify + PostgreSQL + Redis + WebSocket
├── apps/web          Next.js client (auth, connect, chat, devices, settings)
├── apps/mobile       React Native / Expo scaffold + secure-storage contracts
├── apps/worker       Retention / deletion / snap expiry jobs
├── packages/*        types, validation, config, crypto, protocol, api-client, shared, ui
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
- Request IDs via Fastify `genReqId` + `X-Request-ID`
- Structured logging; unhandled errors log name/message only (no secrets/bodies)
- Root scripts: `build`, `lint`, `typecheck`, `test`, `format`, `db:migrate`
- Removed duplicate `apk:*` script entries

### Remaining
- Dedicated ESLint config beyond `tsc --noEmit` lint alias (optional P3)
- Web/mobile E2E harness (later modules)

### Security
- Error responses do not expose stack/SQL/secrets in production-like envs

### Tests
- Covered indirectly via API integration/security suites
- Config package unit tests (Module 02)

### Evidence
- `apps/api/src/shared/errors.ts`, `apps/api/src/main.ts`, `package.json`, `packages/types`

---

# Module 02 — Configuration

**Status:** PERFECT (for current milestone)

### Completed
- Central `loadConfig()` via `@quepii/config` (Zod, fail-closed)
- Environments: `development | test | staging | production`
- Production/staging rejects weak JWT secrets, wildcard CORS, debug/trace logs
- Auth-specific rate limit knobs: `AUTH_RATE_LIMIT_*`
- `REQUIRE_EMAIL_VERIFICATION` (defaults on for staging/production)
- `VERIFY_CODE_TTL_SECONDS`
- Public vs server config separation documented in `.env.example`
- No secrets committed (`.env` / `.ssh` gitignored)

### Remaining
- HttpOnly cookie session transport (Module 04 follow-up / web security — OD-003)

### Security
- Startup fails on invalid/missing security configuration
- CORS never `*` in production-like envs

### Tests
- `packages/config/src/index.test.ts`

### Evidence
- `packages/config/src/index.ts`, `.env.example`, `.github/workflows/ci.yml`

---

# Module 03 — Database & Data Integrity

**Status:** PERFECT (for Modules 01–05 scope)

### Completed
- PostgreSQL migration `001_initial_schema.sql` for users/sessions/devices/connections/security_events (+ more)
- Unique constraints: email/username/phone, refresh token hash, one active partner membership
- Foreign keys and parameterized queries (`pg`)
- Soft-delete filters on auth/profile queries (`deleted_at IS NULL`)
- Transactions for register, password change, deletion, verification confirm
- Deletion path clears partner connection + nulls password_hash/PII in worker

### Remaining
- Full backup/retention runbooks (production ops — later module)
- Profile photo storage (deferred — media module; OD-005)

### Security
- No raw refresh tokens stored; invite/verification codes hashed
- SQL uses bound parameters

### Tests
- `apps/api/tests/integration/database-integrity.test.ts`
- One-partner concurrency test (existing)

### Evidence
- `database/migrations/001_initial_schema.sql`, `apps/api/src/infrastructure/db.ts`, `apps/worker/src/main.ts`

---

# Module 04 — Authentication

**Status:** NEEDS_PERFECTION → **PERFECT** for milestone (email delivery channel deferred)

### Completed
- Register/login/refresh/logout/logout-all
- Argon2id password hashing
- Device-bound JWT access + hashed refresh rotation + reuse detection
- **SECURITY_FIX:** `ensureDeviceForLogin` enforces `user_id` ownership (blocks cross-account device attach)
- Auth endpoint rate limits (`AUTH_RATE_LIMIT_*`)
- Account enumeration-resistant register/login/verify-request messages
- Email verification request/confirm (`auth_verifications`; codes hashed; test-only `debug_code`)
- Register no longer auto-marks email verified
- Password change with full session revocation
- Security events for register/login/fail/verify/password/logout-all
- Soft-deleted / non-active users rejected on refresh

### Remaining
- Out-of-band email/SMS delivery provider (infra) — codes generated/stored; transport not wired
- Password reset / recover flow (schema purpose exists; API not yet — P1 before production)
- Passkeys / WebAuthn (OD-002 deferred)
- HttpOnly cookie storage on web clients (OD-003)

### Security
- Device ownership fix is P0 closed
- `REQUIRE_EMAIL_VERIFICATION` gate for staging/production

### Tests
- `apps/api/tests/security/auth-account.test.ts` (device hijack, refresh reuse, verify, password change)
- Existing `idor.test.ts`, integration auth flows

### Evidence
- `apps/api/src/modules/auth/service.ts`, `apps/api/src/modules/auth/routes.ts`

---

# Module 05 — Account & Profile

**Status:** PERFECT (for milestone; profile media deferred)

### Completed
- GET/PATCH `/v1/me` with explicit DTO (`updateMeSchema`) — mass assignment blocked
- `email_verified` exposed on profile
- Privacy settings GET/PATCH
- Notification preferences GET/PATCH
- Security settings GET/PATCH + security event on update
- Account deletion: revoke sessions/devices, disconnect partner, enqueue `deletion_jobs`
- Worker scrub: connection teardown, push revoke, media mark deleted, PII nulling

### Remaining
- Profile photo upload/ACL (media module / OD-005)
- Admin tooling (out of scope)

### Security
- Profile updates scoped to `request.auth.userId` only
- Deletion fails closed for sessions immediately

### Tests
- Mass assignment, cross-user `/v1/me`, deletion revoke, settings — `auth-account.test.ts`

### Evidence
- `apps/api/src/modules/users/routes.ts`, `apps/api/src/modules/privacy/routes.ts`

---

## Later modules (not in this change)

| Feature | Status |
|---------|--------|
| E2EE libsignal | BLOCKED / NOT_STARTED (Gate 1) |
| Media upload | NOT_STARTED |
| Calls / Push / Snaps product APIs | NOT_STARTED |
| Biometrics / privacy shield clients | NOT_STARTED |

## Open decisions

See `docs/OPEN_DECISIONS.md`. Relevant: OD-002, OD-003, OD-007 (verification transport), OD-006 classification.
