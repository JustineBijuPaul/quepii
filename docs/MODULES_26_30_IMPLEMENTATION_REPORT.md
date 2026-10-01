# Modules 26–30 — Implementation Report

**Date:** 2026-10-01  
**Scope:** API Security • Backend Security • Storage Security • Observability & Audit • Background Jobs  
**Engineering sequence:** Audit → Preserve → Fix → Implement → Test → Attack-Test → Verify → Document

---

## Executive Summary

Modules 26–30 harden Quepii’s coordination layer without weakening E2EE. The API already used Bearer auth, Zod validation, rate limits, and parameterized SQL; this pass added UUID path validation, Cache-Control no-store, privacy-safe metrics, audit helpers, worker GC/push/deletion hardening, and automated attack tests including plaintext sentinels.

**Classification:** NEEDS_PERFECTION across all five modules (production-grade for current milestone; remaining work is ops adapters, OTel, and provider wiring — not auth bypasses).

**Security suite:** `pnpm --filter @quepii/api test:security` → **42/42 pass** (2026-10-01).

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
- `parseUuidParam` on resource path IDs (media, snaps, calls, devices, messages, blocks, crypto, notifications)

### Fixed
- Malformed UUID paths previously risked Postgres 500 → now **400 VALIDATION_ERROR** without SQL leakage
- Unauthenticated inventory test corrected to real GET routes (`/v1/sync`)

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
`modules-26-30.test.ts`: unauth, cache-control, mass assignment, oversized JSON, sentinel E2EE path.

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
- `FOR UPDATE SKIP LOCKED` claim; stale running reclaim; max attempts dead-letter
- Push outbox sentinel rejection
- Structured worker logs without plaintext

### Remaining
- Production FCM/APNs/Web Push adapters (outbox interface ready)
- Richer exponential backoff + jitter configuration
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
| Docs inventory vs API_SPEC drift | Inventory doc added |

---

## Test Results

### Command
```bash
pnpm --filter @quepii/api test:security
```

### Result (2026-10-01)
```text
ℹ tests 42
ℹ pass 42
ℹ fail 0
duration_ms ~7238
```

### Modules 26–30 file only
```bash
cd apps/api && node --import tsx --test tests/security/modules-26-30.test.ts
```
```text
ℹ tests 8
ℹ pass 8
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
