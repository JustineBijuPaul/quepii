# Modules 26–30 — Implementation Report

**Date:** 2026-10-01  
**Scope:** API Security • Backend Security • Storage Security • Observability & Audit • Background Jobs  
**Engineering sequence:** Audit → Preserve → Fix → Implement → Test → Attack-Test → Verify → Document

---

## Executive Summary

Modules 26–30 harden Quepii’s coordination layer without weakening E2EE. The API already used Bearer auth, Zod validation, rate limits, and parameterized SQL; this pass added UUID path validation, Cache-Control no-store, privacy-safe metrics, audit helpers, worker GC/push/deletion hardening, and automated attack tests including plaintext sentinels.

**Classification:** NEEDS_PERFECTION across all five modules (production-grade for current milestone; remaining work is ops adapters, OTel, and provider wiring — not auth bypasses).

**Security suite:** `pnpm --filter @quepii/api test:security` → **46/46 pass** (2026-10-01).

---

## Module 26 — API Security

### Current state
NEEDS_PERFECTION

### Implemented / preserved
- Full route inventory documented in `docs/API_SECURITY.md`
- Auth fail-closed on protected routes; device/session binding
- IDOR coverage (media, sync, reports, devices, calls)
- Zod input validation; mass-assignment whitelist on `/v1/me`
- Global + auth rate limits; body size limits
- Explicit CORS origins; Bearer CSRF model documented
- Helmet + `Cache-Control: no-store` + request IDs
- Sanitized error contract
- Message idempotency via client `message_id`
- `parseUuidParam` on resource path IDs (media, snaps, calls, devices, messages, blocks, crypto, notifications, stickers)
- CORS allowlist; production forbids `CORS_ORIGINS=*`

### Fixed
- Malformed UUID paths previously risked Postgres 500 → now **400 VALIDATION_ERROR** without SQL leakage
- Unauthenticated inventory test corrected to real GET routes (`/v1/sync`)
- Documented routes absent from `API_SPEC.md` (`/v1/health/metrics`, `/v1/security/events`)

### Remaining
- Per-endpoint rate-limit matrix tuning for production traffic shapes
- Optional stricter JSON schema reject-unknown on all bodies
- HttpOnly cookie session migration (documented follow-up)

### Security findings
| ID | Sev | Status |
| -- | --- | ------ |
| Malformed UUID → 500 | P2 | Fixed |
| GET `/v1/messages` absent (404 vs 401) | P3 | Doc/test clarity only |

### Tests
`modules-26-30.test.ts`: unauth, cache-control, mass assignment, oversized JSON, CORS, path traversal, sentinel E2EE path, security headers.

---

## Module 27 — Backend Security

### Current state
NEEDS_PERFECTION

### Implemented / preserved
- Trust boundaries documented (`docs/BACKEND_SECURITY.md`)
- Service-layer authz for messages/media/calls/presence
- Parameterized SQL; no `child_process`
- Secrets from env; Pino redaction
- SSRF avoided: link-preview **local_only**
- WS auth + revocation + rate limits
- No admin HTTP surface

### Fixed
- Path-injection / SQLi-style identifiers return 400 with sanitized body

### Remaining
- Production DB least-privilege role verification (infra)
- Redis AUTH/TLS enforcement in deployed environments
- Dependency CVE monitoring (Module 33)

### Security findings
| ID | Sev | Status |
| -- | --- | ------ |
| SSRF via link preview | P1 historically | Mitigated (no fetch) |
| Redis unauthenticated in local compose | P2 | Ops: enable AUTH in prod |

### Tests
SQLi path non-leak; prior SSRF host rejection; WS unauthorized/revoked device.

---

## Module 28 — Storage Security

### Current state
NEEDS_PERFECTION

### Implemented / preserved
- Ciphertext-only media upload/download path
- Opaque object keys; authorized download
- Worker physical GC + tombstone keys
- Redis ephemeral only; no plaintext messages
- Sentinel `QUEPII_STORAGE_PRIVATE_SENTINEL_26_30` regression test

### Fixed
- Worker uses `object_key` (not incorrect column names) for deletes

### Remaining
- Bucket public-access verification in OCI/prod IaC
- Multipart/orphan cleanup heuristics expansion

### Security findings
| ID | Sev | Status |
| -- | --- | ------ |
| Public bucket risk if misconfigured | P1 ops | Documented; not app code |
| S3 GC previously incomplete | P2 | Worker GC implemented |

### Tests
Media ciphertext upload + stranger IDOR; E2EE sentinel not in responses/outbox.

---

## Module 29 — Observability & Audit

### Current state
NEEDS_PERFECTION

### Implemented / preserved
- Pino redact paths for secrets/ciphertext
- `security_events` + `listOwnSecurityEvents`
- `audit_events` via `recordAuditEvent` (device revoke, security settings)
- `GET /v1/health/metrics` privacy-safe
- Request ID correlation

### Remaining
- Full OpenTelemetry traces (no body capture)
- Centralized alert rules in ops stack
- Tamper-resistant log shipping

### Security findings
| ID | Sev | Status |
| -- | --- | ------ |
| Incomplete metrics surface | P3 | Basic metrics shipped |
| Audit coverage not every endpoint | P3 | Expanded on critical actions |

### Tests
Owner-scoped security events; metrics free of Bearer/password.

---

## Module 30 — Background Jobs

### Current state
NEEDS_PERFECTION

### Implemented / preserved
- Unified `apps/worker` tick architecture
- Snap/media expiry, media GC, call miss, push drain, deletion jobs, token cleanup
- Stale pending-upload cleanup (>24h, conservative)
- `FOR UPDATE SKIP LOCKED` claim; `scheduled_at` respected; stale running reclaim; max attempts dead-letter
- Exponential backoff + jitter on deletion retries (cap 300s)
- Push outbox sentinel rejection
- Structured worker logs without plaintext

### Remaining
- Production FCM/APNs/Web Push adapters (outbox interface ready)
- Dedicated job metrics exporter

### Security findings
| ID | Sev | Status |
| -- | --- | ------ |
| Push consumer was sink-only | P2 | Drain + sentinel guard |
| Concurrent deletion races | P1 historically | SKIP LOCKED |

### Tests
Snap expire/auth tests; outbox plaintext sentinel rejection path in worker + API suites.

---

## Security Findings Summary

### P0 — Critical
None open for Modules 26–30 application code.

### P1 — High
| Finding | Status |
| ------- | ------ |
| Public object storage if infra misconfigured | Residual ops risk — document & verify in Module 34 |
| Redis without AUTH in some local envs | Residual ops — enable in staging/prod |

### P2 — Medium
| Finding | Status |
| ------- | ------ |
| Malformed UUID → 500 | **Fixed** |
| Incomplete push provider adapters | Interface ready; providers TBD |
| Audit coverage gaps | Partial; critical paths covered |

### P3 — Low
| Finding | Status |
| ------- | ------ |
| Metrics/OTel depth | Basic metrics only |
| Docs inventory vs API_SPEC drift | Documented in `API_SECURITY.md`; sync to `API_SPEC.md` later |

---

## Production readiness checklist (Modules 26–30)

### API
- [x] Routes inventoried (`docs/API_SECURITY.md`)
- [x] Protected routes authenticated
- [x] Authorization enforced (service layer)
- [x] IDOR tested
- [x] Input validation (Zod + UUID paths)
- [x] Rate limiting (global + auth)
- [x] Request limits (`bodyLimit`)
- [x] CORS hardened (no `*` in prod-like)
- [x] CSRF reviewed (Bearer-only)
- [x] Errors sanitized
- [x] Idempotency (messages / invites / snaps)

### Backend
- [x] Secrets not hardcoded in app source
- [x] Secrets redacted in logs
- [x] Parameterized DB access
- [ ] Redis AUTH/TLS in deploy (ops — Module 34)
- [x] SSRF: link-preview local_only
- [x] No command execution
- [x] Ciphertext file handling
- [x] WebSocket security verified
- [x] No admin HTTP routes

### Storage
- [ ] Bucket public-access verify in IaC (ops)
- [x] Ciphertext-only media path
- [x] Signed/authorized object access
- [x] Object authorization enforced
- [x] Temp/local ciphertext controlled
- [x] Redis TTLs for presence/typing
- [x] Deletion lifecycle documented
- [x] Storage attack tests passing

### Observability
- [x] Structured logging + redaction
- [x] Correlation IDs
- [x] Security events
- [x] Audit trail (critical actions)
- [x] Privacy-safe metrics
- [ ] Full distributed tracing (follow-up)
- [ ] Centralized alerts (ops)
- [x] No plaintext in metrics/outbox tests

### Jobs
- [x] Queue architecture documented
- [x] Idempotency
- [x] Retry + backoff/jitter
- [x] Dead-letter (max attempts)
- [x] Stale running reclaim
- [x] Concurrent claim (SKIP LOCKED)
- [x] Cleanup jobs (snaps/media/pending/tokens)
- [x] Snap expiration
- [x] Notification outbox drain
- [x] Outbox plaintext tests

---

## Test Results

### Command
```bash
pnpm --filter @quepii/api test:security
```

### Result (2026-10-01)
```text
ℹ tests 46
ℹ pass 46
ℹ fail 0
duration_ms ~7110
```

### Modules 26–30 file only
```bash
cd apps/api && node --import tsx --test tests/security/modules-26-30.test.ts
```
```text
ℹ tests 12
ℹ pass 12
ℹ fail 0
```

### Typecheck
```bash
pnpm --filter @quepii/api exec tsc -p tsconfig.json --noEmit
pnpm --filter @quepii/worker exec tsc -p tsconfig.json --noEmit
```
Exit code **0** (no errors).

---

## E2EE Boundary Verification

Sentinel: `QUEPII_PRIVATE_BOUNDARY_26_30_SENTINEL_12345`  
Storage sentinel: `QUEPII_STORAGE_PRIVATE_SENTINEL_26_30`

| Layer | Plaintext sentinel observed? |
| ----- | ---------------------------- |
| API response bodies | **No** (tested) |
| Database message path | Prior E2EE suite: ciphertext only |
| Redis push outbox | **No** (tested) |
| Object storage upload | Ciphertext bytes only (client encrypt / test cipher prefix) |
| Logs / metrics | **No** secrets/plaintext in metrics body (tested) |
| Job payloads | IDs / object keys only |
| Notifications | Metadata types only |
| Temporary files | Ciphertext staging only when local storage |

---

## Remaining Blockers

None blocking Modules 26–30 application completion. Production readiness still depends on:

- Infra secrets/Redis AUTH/TLS/bucket policies (Modules 33–34)
- Push provider credentials and adapters
- Gate 1 crypto (Double Ratchet) remains separate/blocked as before

---

## Recommended Next Module Dependencies

| Next | Depends on 26–30 |
| ---- | ---------------- |
| 31 Testing & Quality | Reuse security suites + expand worker concurrency harness |
| 32 Performance | Metrics endpoint + worker queue depth as SLIs |
| 33 CI/CD & Supply Chain | Keep `test:security` in CI; secret scanning |
| 34 Infrastructure & OCI | Enforce Redis AUTH, private buckets, least-privilege DB |
| 35 Backup & DR | Align deletion/GC honesty with backup retention |

---

## Documentation produced

- `docs/API_SECURITY.md`
- `docs/BACKEND_SECURITY.md`
- `docs/STORAGE_SECURITY.md`
- `docs/OBSERVABILITY_AUDIT.md`
- `docs/BACKGROUND_JOBS.md`
- `docs/MODULES_26_30_IMPLEMENTATION_REPORT.md`
- `docs/IMPLEMENTATION_STATUS.md` (matrix update)
