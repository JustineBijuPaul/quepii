# Quepii Comprehensive Implementation Status

> **2026-10-09:** This audit is historical (commit `1e734bd`, 2026-10-02). Push adapters, WebRTC client code, and a web shell now exist. Go-live status is in `docs/PRODUCTION_READINESS_MASTER_AUDIT.md`: full production **NOT READY**. Double Ratchet remains **BLOCKED**.

| Field | Value |
| ----- | ----- |
| **Audit Date** | 2026-10-02 (UTC) |
| **Repository Commit** | `1e734bde97ea8b864bb197c301a8cf1ff49668ef` |
| **Branch** | `main` |
| **Auditor** | Automated repository audit (principal architect / security / DevSecOps / QA) |
| **Environment** | Local Docker Postgres (`:5434`) + Redis (`:6380`); code inspection of OCI deploy artifacts |
| **Working Tree** | **CLEAN** (`git status --short` empty at audit start) |
| **AUDIT REPOSITORY STATE** | CLEAN |

> **Method:** Evidence priority = executable code → tests → config/deploy → migrations → CI → IaC → docs. Prior reports reconciled, not trusted. Application code was **not** modified.

---

## Executive Summary

- Quepii is a **pnpm monorepo**: `apps/{api,web,mobile,worker}`, `packages/{crypto,config,shared,types,validation,protocol,api-client,ui}`, `database/migrations`, Docker/Caddy/deploy scripts.
- **Application security boundary is real:** messages/media store **ciphertext only**; security suite **64/64 PASS** (re-run 2026-10-02); E2EE sentinels through Module 42 hold in API/DB/Redis/push outbox/metrics.
- **Couple isolation** enforced in DB (unique active partner) + API + concurrency tests (**5/5 integration PASS**).
- **E2EE shipping path** is X3DH + **symmetric-key ratchet** (`packages/crypto/src/sessions/x3dh.ts`). **Full DH Double Ratchet / libsignal = BLOCKED** (Gate 1), not implemented.
- **Push providers** (FCM/APNs/Web Push) = outbox only; **no delivery adapters**.
- **WebRTC:** server signaling + TURN credential minting exist; **no client `RTCPeerConnection`** found under `apps/`.
- **Email/OTP transport** = not implemented (hashed codes + `debug_code` in non-prod); OCI compose forces `REQUIRE_EMAIL_VERIFICATION=false`.
- **`infrastructure/terraform/`** = **0 files** (also empty `kubernetes/`, `nginx/`). OCI path is **compose + Caddy + shell deploy**, not IaC.
- **Vault / secrets manager** = documentation only; no binding in apps/infra code.
- **Production backups/alerts** = local `scripts/backup/*` + dumps exist; scheduled OCI backup + alert pipeline **NOT VERIFIED**.
- **Admin** RBAC + password step-up implemented; **MFA challenge NOT IMPLEMENTED**; no admin web UI.
- **Mobile** APK build/signing scripts exist; chat UI is largely a **requirements stub**; offline outbox web-only.
- **Accessibility automation** (axe/Lighthouse CI) = **NOT IMPLEMENTED**.
- **CI:** gitleaks + unit/integ/security; `pnpm audit` is **soft-fail** (`continue-on-error: true`).
- Docs generally match code on major gaps; residual overclaims: historical “64/64” without re-run context, missing `auth-journey.mjs`, “PERFECT*” vocabulary in `FINAL_AUDIT_REPORT.md` (not used here).
- **FINAL PRODUCTION STATUS: PASS WITH CONDITIONS** (application evidence strong; production ops/IaC incomplete).

---

## Architecture Discovered

```text
┌─────────────┐   TLS + Bearer JWT    ┌──────────────┐
│ apps/web    │ ────────────────────► │ apps/api     │──► PostgreSQL (ciphertext)
│ apps/mobile │   ciphertext payloads │ Fastify + WS │──► Redis (presence/typing/push outbox)
└─────────────┘                       └──────┬───────┘──► Object storage / local FS (ciphertext)
                                             │
                                      apps/worker (GC, snaps, push drain stub)
                                             │
                      Admin JWT (aud=quepii-admin) ──► /v1/admin/* (metadata only)

Deploy evidence: docker-compose.yml | docker-compose.oci.yml | infrastructure/caddy |
                 scripts/deploy-oci.sh | scripts/publish-apk-to-oci.sh
IaC: infrastructure/terraform = EMPTY
```

**Clients hold plaintext + private keys.** Backend stores ciphertext, public keys, auth hashes, metadata.

---

## 42-Module Matrix

| # | Module | Status | Implemented | Partial / Missing | Blocked | Tests (this audit) | Evidence | Next Action |
| - | ------ | ------ | ----------- | ----------------- | ------- | ------------------ | -------- | ----------- |
| 01 | Foundation | **IMPLEMENTED** | pnpm/turbo workspace, Dockerfiles, compose, scripts | Empty terraform/k8s dirs | — | unit packages | `pnpm-workspace.yaml`, `turbo.json`, `infrastructure/docker/*` | Remove or fill empty IaC dirs |
| 02 | Configuration | **PARTIAL** | Zod `loadConfig`, env examples, fail-closed prod | Vault binding absent; committed `.env.test` | — | config 6/6 | `packages/config`, `.env*.example` | Wire secret manager; stop committing test secrets if undesired |
| 03 | Database | **IMPLEMENTED** | Migrations 001–004, FKs, couple uniqueness | `003` missing `.down.sql` | — | integ DB 2/2 | `database/migrations/*` | Add down for 003 |
| 04 | Authentication | **PARTIAL** | register/login/refresh/logout, argon2, RL, reuse detection | **No email transport**; password reset incomplete vs product ideal | — | security+integ | `apps/api/src/modules/auth/*` | SMTP/provider + enable verification safely |
| 05 | Account/Profile | **PARTIAL** | `/v1/me` GET/PATCH/DELETE | Profile photo write absent | — | security | `users/routes.ts` | Profile media link API or drop field |
| 06 | Devices | **IMPLEMENTED** | register/list/revoke/verify flag, prekey tables | Safety-number ceremony thin | — | security | `devices/*` | Stronger verify UX |
| 07 | Crypto identity | **IMPLEMENTED** | Ed25519/X25519, prekeys, client-side private keys | Web IDB extractable keys | — | crypto+security | `packages/crypto`, `crypto/routes.ts` | Wrap keys (WebAuthn) |
| 08 | E2EE sessions | **PARTIAL** | X3DH + symmetric ratchet encrypt/decrypt | Full DH Double Ratchet; durable session store | **Full DR BLOCKED** | crypto 6/6 + E2EE security | `x3dh.ts`, Gate 1 comments | Gate 1 libsignal + durable store |
| 09 | Couple connection | **IMPLEMENTED** | invite/redeem/accept/disconnect, DB invariant | — | — | concurrency+security | `connections/*`, migration unique index | Keep CI |
| 10 | Messaging | **IMPLEMENTED** | ciphertext send/ack/delivery, idempotency | Server cannot AEAD-validate (by design) | — | security sentinels | `messages/*` | Client encrypt-before-send hardening |
| 11 | Message sync | **IMPLEMENTED** | cursors, sync endpoints | Legacy cursor still accepted | — | security | `sync-cursor.ts`, `002_*` | Deprecate legacy cursor |
| 12 | Media | **IMPLEMENTED** | upload session, ciphertext store, IDOR tests | Prod bucket IAM NOT VERIFIED | — | security | `media/*`, `object-storage.ts` | Verify private buckets in OCI |
| 13 | Voice notes | **PARTIAL** | `voice_note` kind + limits | Demo 2.5s recorder; thin playback UX | — | security type path | `chat/page.tsx`, media service | Hold-to-record + player |
| 14 | Stickers/reactions | **PARTIAL** | sticker packs API; reaction message type | No reaction UI; no custom packs | — | security | `stickers/*`, messages | Reaction UI |
| 15 | Snaps | **IMPLEMENTED** | create/open/ack/delete, atomic open, worker expire | Screenshot limits platform-bound | — | security | `snaps/*`, worker | Client honesty UX |
| 16 | Social links | **IMPLEMENTED** | local_only preview, SSRF blocks | No OG fetch (intentional) | — | shared+security | `packages/shared/src/links.ts` | Keep local_only |
| 17 | Presence/typing | **IMPLEMENTED** | Redis TTL, couple/block gates, WS | `KEYS` scan risk under load | — | security | `presence/*`, `ws/*` | Replace KEYS |
| 18 | Notifications | **PARTIAL** | token CRUD, Redis outbox (no plaintext) | **FCM/APNs/Web Push adapters missing** | — | security | `notifications/*`, worker drain stub | Wire providers |
| 19 | Calling | **PARTIAL** | signaling API + TURN credentials + coturn compose | **No RTCPeerConnection client** | — | security signaling | `calls/*` | Client WebRTC media |
| 20 | Privacy/app lock | **PARTIAL** | settings API, PrivacyShield, mobile PIN hash | Unlock can be weak; native biometrics deferred | — | security settings | `privacy/*`, privacy-lock libs | Fail-closed lock |
| 21 | Web security | **IMPLEMENTED** | CSP/HSTS/COOP/helmet/middleware | `unsafe-inline` scripts; Bearer in JS | — | security headers | `next.config.ts`, `main.ts` | CSP nonces |
| 22 | Mobile security | **PARTIAL** | SecureStore, cleartext off, APK signing scripts | Hardcoded local keystore passphrase in script; iOS thin | — | deep-link unit | `secure-storage.ts`, `build-android-apk.sh` | CI secrets for signing |
| 23 | Offline | **PARTIAL** | Web ciphertext outbox IDB | Mobile offline **NOT IMPLEMENTED** | — | manual code path | `offline-queue.ts` | Mobile outbox |
| 24 | Blocking/reporting | **IMPLEMENTED** | block/unblock/report, enforcement | Admin triage UI thin | — | security | `blocks/*`, `reports/*` | Admin review |
| 25 | Realtime | **IMPLEMENTED** | WS auth, Redis fan-out, revoke close | Redis-down local fallback; query token legacy | — | security WS | `ws/hub.ts`, `ws/routes.ts` | Fail-closed Redis in prod |
| 26 | API security | **IMPLEMENTED** | ~88 routes, authz, RL, validation, error contract | Prod RL tuning NOT VERIFIED | — | modules-26-30 | `main.ts`, middleware | OpenAPI matrix optional |
| 27 | Backend security | **IMPLEMENTED** | No eval/child_process; parameterized SQL | Redis AUTH ops NOT VERIFIED | — | security | grep + SQL usage | Enforce Redis AUTH |
| 28 | Storage security | **PARTIAL** | ciphertext object keys, classification docs | Bucket public-block NOT VERIFIED | — | security media | `object-storage.ts` | OCI bucket proof |
| 29 | Observability | **PARTIAL** | Pino redact, metrics, security/audit events | No OTel/dashboards/alerts in repo | — | security | `health/routes.ts`, `security/*` | Alerting pipeline |
| 30 | Background jobs | **PARTIAL** | worker ticks, SKIP LOCKED, sentinel reject | Push adapters; worker omitted on OCI micro | — | worker 3/3 | `apps/worker/src/main.ts` | Providers + deploy target |
| 31 | Testing | **PARTIAL** | security 64, integ 5, package units | `tests/e2e` empty; no Playwright CI | — | re-run below | `apps/api/tests/**` | E2E CI |
| 32 | Performance | **PARTIAL** | health baseline script + artifact | No auth/WS load; missing `auth-journey.mjs` | — | sync limit tests | `scripts/perf/baseline.mjs` | Load harness |
| 33 | CI/CD | **PARTIAL** | gitleaks, frozen lockfile, test gate | audit soft-fail; actions tag-pinned | — | `ci.yml` | `.github/workflows/*` | Hard-fail critical CVEs |
| 34 | OCI infrastructure | **PARTIAL** | compose.oci, Caddy, deploy/publish scripts | Terraform empty; live NSG/IAM NOT VERIFIED | **IaC BLOCKED** | — | `docker-compose.oci.yml`, empty `terraform/` | Commit/apply Terraform |
| 35 | Backup & DR | **PARTIAL** | local dump + restore-verify scripts | Prod schedule/alerts/drill NOT VERIFIED | — | scripts exist | `scripts/backup/*` | Managed backups + drill |
| 36 | Admin ops | **PARTIAL** | admin JWT, RBAC, step-up, maintenance, flags | MFA not enforced; no admin UI; no `actor_admin_id` | — | modules-36-40 | `admin/*`, `004_*` | MFA + audit actor |
| 37 | UX/UI | **PARTIAL** | web auth/connect/chat/devices/settings | Calls/media thin; mobile chat stub | — | manual | `apps/web/src/app/*`, `ChatScreen.ts` | Mobile parity |
| 38 | Accessibility | **PARTIAL** | skip link, labels, live regions, reduced motion | axe/Lighthouse CI **NOT IMPLEMENTED** | — | code inspection | `ACCESSIBILITY.md`, UI CSS | axe CI |
| 39 | Documentation | **PARTIAL** | extensive docs + index | Some drift (PERFECT*, missing journey script) | — | reconciliation | `docs/*` | Align vocabulary |
| 40 | Security validation | **IMPLEMENTED** | sentinel suite Modules 16–42 | External pen-test NOT VERIFIED | — | 64/64 security | `SECURITY_VALIDATION_REPORT.md`, tests | External assessment |
| 41 | Production readiness | **PARTIAL** | checklists, smoke script, env inventory | Vault/backups/alerts/IaC open | — | smoke surface tests | `RELEASE_GO_LIVE_CHECKLIST.md` | Close P1 gates |
| 42 | Final audit | **IMPLEMENTED** | prior final report + this comprehensive audit | Production still conditional | — | sentinel 42 tests | `FINAL_AUDIT_REPORT.md` | Re-verify before launch |

**Counts:** Implemented **18** · Partial **24** · Not Implemented **0** (module-level) · Blocked **0** (module-level; DR/IaC blocked as **features**) · Broken **0** · Deferred (features inside modules) · Not Verified (ops items below)

---

## Feature Matrix

| Feature | Status | Evidence note |
| ------- | ------ | ------------- |
| Registration | IMPLEMENTED | `POST /v1/auth/register` |
| Login | IMPLEMENTED | + device required |
| OTP / email verify | PARTIAL | hash+confirm; **no transport** |
| Password reset | PARTIAL / NOT IMPLEMENTED | change-when-authed exists; classic reset flow thin |
| Profiles | PARTIAL | no photo write |
| Devices | IMPLEMENTED | |
| Key generation | IMPLEMENTED | client-side |
| X3DH | IMPLEMENTED | |
| Double Ratchet (full DH) | **BLOCKED** | Gate 1 |
| Couple connection | IMPLEMENTED | |
| QR / invite | IMPLEMENTED | invite token path |
| Messaging | IMPLEMENTED | ciphertext |
| Sync | IMPLEMENTED | |
| Media | IMPLEMENTED | |
| Voice notes | PARTIAL | |
| Stickers | PARTIAL | builtin packs |
| Reactions | PARTIAL | type only / no UI |
| Snaps | IMPLEMENTED | |
| Social links | IMPLEMENTED | local_only |
| Presence | IMPLEMENTED | |
| Typing | IMPLEMENTED | |
| Push delivery | PARTIAL | outbox only |
| WebRTC media | PARTIAL | signaling only |
| TURN | PARTIAL | API mint + compose; client unused |
| Biometrics | PARTIAL / DEFERRED | flags + opportunistic WebAuthn |
| App lock | PARTIAL | |
| Web security headers | IMPLEMENTED | |
| Mobile security | PARTIAL | |
| Offline mode | PARTIAL | web only |
| Blocking | IMPLEMENTED | |
| Reporting | IMPLEMENTED | |
| WebSockets | IMPLEMENTED | |
| API security | IMPLEMENTED | |
| Backend security | IMPLEMENTED | |
| Storage ciphertext | IMPLEMENTED | ops bucket NOT VERIFIED |
| Logging redact | IMPLEMENTED | |
| Audit events | PARTIAL | admin actor gap |
| Workers | PARTIAL | |
| Testing | PARTIAL | |
| Performance | PARTIAL | |
| CI/CD | PARTIAL | |
| Terraform | **NOT IMPLEMENTED** | empty dir |
| OCI deploy scripts | PARTIAL | compose path |
| Vault | **NOT IMPLEMENTED** | docs only |
| Backups local | IMPLEMENTED | scripts |
| Backups prod | **NOT VERIFIED** | |
| Restore local | PARTIAL | scripts+dumps exist; drill not re-run this audit |
| Restore prod | **NOT VERIFIED** | |
| Admin RBAC | IMPLEMENTED | |
| Admin MFA | **NOT IMPLEMENTED** | column only |
| Accessibility code | PARTIAL | |
| Accessibility automation | **NOT IMPLEMENTED** | |
| Documentation | PARTIAL | |
| Security validation suite | IMPLEMENTED | |
| Production readiness | PARTIAL | |

---

## API Inventory

Discovered from `apps/api/src/**/routes.ts` (~88 bindings). Columns abbreviated: Auth = requireAuth/admin; Couple = couple-scoped authz in service.

| Method | Route | Auth | Role | Couple | Validation | RL | Sensitive | Test | Status |
| ------ | ----- | ---- | ---- | ------ | ---------- | -- | --------- | ---- | ------ |
| GET | `/health`, `/v1/health` | No | — | — | — | global | none | yes | IMPLEMENTED |
| GET | `/ready`, `/v1/ready` | No | — | — | DB/Redis check | global | none | yes | IMPLEMENTED |
| GET | `/v1/health/metrics` | No | — | — | — | global | ops meta | yes | PARTIAL (unauth) |
| POST | `/v1/auth/register` | No | — | — | Zod | auth RL | password | yes | IMPLEMENTED |
| POST | `/v1/auth/login` | No | — | — | Zod | auth RL | tokens | yes | IMPLEMENTED |
| POST | `/v1/auth/refresh` | No | — | — | Zod | auth RL | tokens | yes | IMPLEMENTED |
| POST | `/v1/auth/logout` | Yes | user | — | — | — | session | yes | IMPLEMENTED |
| POST | `/v1/auth/logout-all` | Yes | user | — | — | — | sessions | yes | IMPLEMENTED |
| POST | `/v1/auth/verify/request` | No | — | — | Zod | auth RL | OTP hash | partial | PARTIAL |
| POST | `/v1/auth/verify/confirm` | No | — | — | Zod | auth RL | OTP | yes | IMPLEMENTED |
| POST | `/v1/auth/password/change` | Yes | user | — | Zod | auth RL | password | yes | IMPLEMENTED |
| GET/PATCH/DELETE | `/v1/me` | Yes | user | — | Zod | — | PII | yes | PARTIAL (photo) |
| GET/POST | `/v1/devices` | Yes | user | — | Zod | — | pubkeys | yes | IMPLEMENTED |
| POST | `/v1/devices/:id/revoke\|verify` | Yes | owner | — | UUID | — | device | yes | IMPLEMENTED |
| GET/POST… | `/v1/connection*` | Yes | user | Yes | Zod | — | invite | yes | IMPLEMENTED |
| POST | `/v1/messages` | Yes | user | Yes | ciphertext req | — | ciphertext | yes | IMPLEMENTED |
| GET | `/v1/sync`, conversation sync/messages | Yes | user | Yes | cursor | — | ciphertext | yes | IMPLEMENTED |
| POST | `/v1/messages/:id/delivery\|ack` | Yes | user | Yes | Zod | — | meta | yes | IMPLEMENTED |
| * | `/v1/media/*` | Yes | owner/partner | Yes | Zod/size | — | ciphertext | yes | IMPLEMENTED |
| * | `/v1/snaps*` | Yes | couple | Yes | Zod | — | ciphertext meta | yes | IMPLEMENTED |
| GET | `/v1/stickers/packs*` | Yes | user | — | — | — | catalog | yes | IMPLEMENTED |
| POST | `/v1/link-preview` | Yes | user | — | URL rules | — | URL | yes | IMPLEMENTED |
| GET/POST | `/v1/presence` | Yes | user | Yes | — | typing RL | ephemeral | yes | IMPLEMENTED |
| * | `/v1/notifications/devices*` | Yes | user | — | Zod | — | push token | yes | PARTIAL |
| * | `/v1/calls*` | Yes | couple | Yes | Zod | — | SDP/ICE | signaling | PARTIAL |
| * | `/v1/crypto/prekeys*` | Yes | owner/partner | partner fetch | Zod | — | pubkeys | yes | IMPLEMENTED |
| * | `/v1/privacy\|notification\|security/*` | Yes | user | — | Zod | — | prefs | yes | IMPLEMENTED |
| GET | `/v1/security/events` | Yes | owner | — | — | — | meta | yes | IMPLEMENTED |
| * | `/v1/blocks*`, `/v1/reports` | Yes | partner | Yes | Zod | report RL | meta | yes | IMPLEMENTED |
| GET | `/v1/ws` | Token | user | Yes | — | WS RL | events | yes | IMPLEMENTED |
| POST | `/v1/admin/auth/login` | No | admin | — | Zod | 10/min | admin JWT | yes | IMPLEMENTED |
| POST | `/v1/admin/auth/step-up\|logout` | Admin | admin | — | Zod | — | step-up | yes | IMPLEMENTED |
| GET | `/v1/admin/ops/dashboard` | Admin | ops:read | — | — | — | ops | yes | IMPLEMENTED |
| GET | `/v1/admin/security\|audit/events` | Admin | read perms | — | — | — | meta | yes | IMPLEMENTED |
| GET/POST | `/v1/admin/accounts/:id/*` | Admin | account:* | — | UUID | — | account meta | yes | IMPLEMENTED |
| POST | `/v1/admin/devices/:id/revoke` | Admin | device:write | — | UUID | — | device | yes | IMPLEMENTED |
| GET/PATCH | `/v1/admin/feature-flags*` | Admin | flags:* | — | Zod | — | flags | yes | IMPLEMENTED |
| POST | `/v1/admin/maintenance` | Admin | maintenance:write | — | Zod | — | mode | yes | IMPLEMENTED |

Full OpenAPI export not present in repo; inventory is source-derived.

---

## Database Inventory

| Table | Purpose | PII | E2EE ciphertext | Plaintext sensitive | FKs/Uniques | Retention/Deletion | Status |
| ----- | ------- | --- | --------------- | ------------------- | ----------- | ------------------ | ------ |
| users | accounts | email, names | no | password_hash | unique email/username | deletion_jobs | IMPLEMENTED |
| devices | device registry | metadata | no | — | user FK | revoke | IMPLEMENTED |
| device_push_tokens | push tokens | token | no | push token | device FK | revoke | IMPLEMENTED |
| sessions | auth sessions | — | no | refresh_token_hash | unique hash | logout | IMPLEMENTED |
| auth_verifications | OTP | — | no | code_hash | — | TTL | IMPLEMENTED |
| connections / members / invitations | couple | — | no | invite hash | **one active partner** | disconnect | IMPLEMENTED |
| conversations / messages | chat | — | **ciphertext BYTEA** | none intended | conversation FK | soft paths | IMPLEMENTED |
| message_delivery / idempotency | delivery | — | no | — | — | — | IMPLEMENTED |
| identity_keys / signed_prekeys / one_time_prekeys | public crypto | — | no | **public only** | device FK | rotate/consume | IMPLEMENTED |
| media_objects / message_media | media meta | — | hash/refs | no plaintext media | — | GC worker | IMPLEMENTED |
| snaps | snap meta | — | via media | — | — | expire worker | IMPLEMENTED |
| sticker_packs / stickers | catalog | — | no | — | — | seed | IMPLEMENTED |
| calls | signaling meta | — | no SDP body durable? | signaling fields | — | timeout | IMPLEMENTED |
| notification_preferences / privacy_settings / security_settings | prefs | — | no | — | user FK | — | IMPLEMENTED |
| security_events / audit_events | audit | ids | no | no content | — | — | PARTIAL (admin actor) |
| deletion_jobs | account delete | — | no | — | — | worker | IMPLEMENTED |
| blocks / reports | abuse | — | no | categories | partner scope | — | IMPLEMENTED |
| device_sync_cursors | sync | — | no | cursor | device+conv | — | IMPLEMENTED |
| admin_accounts / admin_sessions | admin | admin email | no | password_hash | — | — | IMPLEMENTED |
| feature_flags / system_settings | ops | — | no | maintenance msg | — | — | IMPLEMENTED |

**No table designed to store message plaintext, media plaintext, or private keys** (schema comments + BYTEA ciphertext columns).

---

## E2EE Boundary Audit

```text
User A plaintext
  → Client encrypt (X3DHSessionProtocol / media seal)
  → Ciphertext over TLS → API
  → PostgreSQL messages.ciphertext / object storage bytes
  → Redis fan-out / push outbox (metadata/token_fp only — tested)
  → User B client decrypt → plaintext
```

| Stage | Plaintext exposed? | Evidence |
| ----- | ------------------ | -------- |
| API request body for messages | Must be ciphertext bytes | validation + tests |
| DB | No (BYTEA ciphertext) | migration + sentinel tests |
| Redis push outbox | No sentinel | modules-26-30 / 41-42 |
| Metrics/errors | No sentinel | modules-41-42 |
| Admin surfaces | No message bodies | modules-36-40 |
| Worker | Rejects unsafe outbox payloads | `job-policy.test.ts` |

**Media / voice / snaps:** client encrypt before upload; server stores opaque bytes.  
**Calls:** DTLS-SRTP expected for media; **server decrypt media: NO** for A/V payload path (signaling is metadata). Client media path **NOT IMPLEMENTED**, so end-to-end call privacy **NOT VERIFIED** in product UX.

Sentinels exercised: `QUEPII_*_SENTINEL_*` including `QUEPII_SECURITY_VALIDATION_PRIVATE_SENTINEL_36_40_12345` and `QUEPII_FINAL_AUDIT_PRIVATE_SENTINEL_42_12345` — **PASS** in 2026-10-02 security run.

---

## Couple Isolation Audit

| Attack | Result | Evidence |
| ------ | ------ | -------- |
| A→B then A→C | Denied | unique active partner + tests |
| Concurrent third join | Denied | `one-partner-concurrency`, module42 |
| Cross-user message/media IDOR | Denied | idor + media tests |
| Admin read plaintext | Denied | admin returns metadata; sentinel |
| Device revoke blocks sync | Enforced | module31/36 tests |

---

## Security Findings

### P0 — Critical

*None evidenced in this audit* (no plaintext E2EE breach in server path; suite green).

### P1 — High

| ID | Module | Title | Evidence | Impact | Production Blocking? |
| -- | ------ | ----- | -------- | ------ | -------------------- |
| F41-01 | 34 | OCI IaC empty | `infrastructure/terraform/` 0 files | No reproducible private networking/IAM | **YES** for unqualified prod |
| F41-02 | 02/41 | No Vault/secrets manager | grep apps/infra: no vault binding; deploy uses host `.env` | Secret sprawl / rotation failure | **YES** |
| F41-03 | 35/29 | Prod backups + alerts NOT VERIFIED | local scripts only; no alert rules | Data-loss / silent failure | **YES** |
| F04-01 | 04 | Email/OTP transport missing | no nodemailer/SES/etc.; OCI disables verification | Account verification unusable when required | **YES** if verification required |
| F08-01 | 08 | Full Double Ratchet BLOCKED | `x3dh.ts` Gate 1 comments; no libsignal | Weaker FS vs CRYPTOGRAPHY_SPEC ideal | Risk-accept or YES vs strict crypto policy |
| F18-01 | 18 | Push adapters missing | worker “Production: FCM/APNs…” stub | No mobile push delivery | Product blocker for push UX |
| F19-01 | 19 | No WebRTC client | zero `RTCPeerConnection` | Calls not productized | Product blocker for A/V |
| F33-01 | 33 | `pnpm audit` soft-fail | `ci.yml` continue-on-error | Known CVEs may ship | **CONDITIONAL** |

### P2 — Medium

| ID | Title | Evidence |
| -- | ----- | -------- |
| F20-01 | App lock can unlock weakly | PrivacyShield paths |
| F22-01 | Release keystore password in build script | `build-android-apk.sh` |
| F23-01 | Mobile offline missing | no mobile outbox |
| F25-01 | WS Redis fallback local-only | hub code |
| F29-01 | Metrics unauthenticated | `/v1/health/metrics` |
| F36-01 | Admin MFA not enforced | `mfa_required` column only |
| F36-02 | No `actor_admin_id` on audit_events | schema |
| F37-01 | Mobile chat stub | `ChatScreen.ts` requirements only |
| F38-01 | No axe CI | no deps/workflows |
| F02-01 | `.env.test` tracked in git | `git ls-files .env.test` |

### P3 — Low

| ID | Title |
| -- | ----- |
| F03-01 | Migration 003 missing down |
| F11-01 | Legacy sync cursor |
| F17-01 | Redis `KEYS` for presence |
| F21-01 | CSP `unsafe-inline` |
| F32-01 | Missing `auth-journey.mjs` |
| F39-01 | Docs use non-standard “PERFECT*” statuses |

---

## Production Readiness

| Area | Application Evidence | Production Evidence | Status | Blocker |
| ---- | -------------------- | ------------------- | ------ | ------- |
| API | Fastify routes, 64 security tests | smoke script; OCI compose binds localhost | PARTIAL | edge/NSG NOT VERIFIED from repo |
| Database | migrations + integrity tests | compose Postgres | PARTIAL | managed HA NOT VERIFIED |
| E2EE | X3DH+sym ratchet + sentinels | same code path | PARTIAL | full DR BLOCKED |
| OCI | compose/Caddy/deploy scripts | live console NOT VERIFIED here | PARTIAL / NOT VERIFIED | Terraform empty |
| Vault | — | — | NOT IMPLEMENTED | YES |
| Backups | local scripts/dumps | schedule/alerts — | NOT VERIFIED | YES |
| Alerts | docs only | — | NOT IMPLEMENTED | YES |
| Email | OTP hash path | disabled on OCI compose | PARTIAL | YES if required |
| CI/CD | GitHub Actions | audit soft-fail | PARTIAL | CONDITIONAL |
| Mobile | APK scripts | signing hygiene | PARTIAL | — |
| Web | Next app + headers | CSP residual | PARTIAL | — |

---

## Infrastructure

| Item | Status | Evidence |
| ---- | ------ | -------- |
| Docker Compose (dev/prod example/OCI lean) | PARTIAL | `docker-compose*.yml` |
| Caddy TLS site file | PARTIAL | `infrastructure/caddy/quepii.Caddyfile` |
| Deploy/publish scripts | PARTIAL | `scripts/deploy-oci.sh`, `publish-apk-to-oci.sh` |
| Terraform | **NOT IMPLEMENTED** | empty directory |
| Kubernetes / nginx dirs | **NOT IMPLEMENTED** | empty |
| Vault | **NOT IMPLEMENTED** | docs only |
| Coturn (compose) | PARTIAL | `docker-compose.yml` service |
| Worker on OCI micro | DEFERRED / NOT APPLICABLE | omitted from `docker-compose.oci.yml` by design |

---

## Backup & DR

| Item | Status | Evidence |
| ---- | ------ | -------- |
| Local `pg-backup.sh` | IMPLEMENTED | `scripts/backup/pg-backup.sh` |
| Local restore verify | PARTIAL | script + `.backups/*.dump` present; **drill not re-executed this audit** |
| Production managed backups | NOT VERIFIED | no automation in repo |
| Object storage DR | NOT VERIFIED | — |
| RTO/RPO | DOCUMENTED | runbooks; operational proof NOT VERIFIED |
| Backup failure alerts | NOT IMPLEMENTED | — |

---

## Testing

| Suite | Passed | Failed | Skipped | Not Run | Notes |
| ----- | ------ | ------ | ------- | ------- | ----- |
| `apps/api` security (64) | **64** | 0 | 0 | — | Re-run 2026-10-02 vs local API |
| `apps/api` integration (5) | **5** | 0 | 0 | — | Same |
| `@quepii/crypto` | 6 | 0 | 0 | — | |
| `@quepii/config` | 6 | 0 | 0 | — | |
| `@quepii/shared` | 5 | 0 | 0 | — | |
| `@quepii/api` unit (sync-cursor) | 3 | 0 | 0 | — | |
| `@quepii/worker` | 3 | 0 | 0 | — | |
| E2E (`tests/e2e`) | — | — | — | **empty** | NOT RUN |
| Load (`tests/load`) | — | — | — | empty/minimal | NOT RUN |
| axe / Lighthouse | — | — | — | **no harness** | NOT RUN |
| External pen-test | — | — | — | — | NOT VERIFIED |

**64/64 PASS — BUT COVERAGE GAPS:** no browser E2E; no real FCM/APNs; no WebRTC media; no multi-region; no production restore; no axe; performance only health baseline; Double Ratchet not tested because not implemented.

---

## Documentation Discrepancies

| Claim | Document | Actual Evidence | Actual Status | Discrepancy |
| ----- | -------- | --------------- | ------------- | ----------- |
| Module statuses “PERFECT*” | `FINAL_AUDIT_REPORT.md` | Non-standard vocabulary; modules still have gaps | PARTIAL language | Inflated wording vs this audit vocabulary |
| OCI production infrastructure | various | Terraform empty; compose-only | PARTIAL / NOT VERIFIED | Must not read as full IaC |
| Vault for secrets | OCI/prod docs | No code binding | NOT IMPLEMENTED | Docs aspirational |
| 64/64 historical | FINAL / PRODUCTION_READINESS | Reconfirmed this audit when API up | IMPLEMENTED (tests) | OK if dated; failed if API down |
| `auth-journey.mjs` | PERF notes | File absent | NOT IMPLEMENTED | Doc drift |
| Email verification production | AUTH docs | No transport; OCI disables flag | PARTIAL | Sidestep ≠ fix |
| Double Ratchet readiness | CRYPTO vs some summaries | X3DH+sym only | BLOCKED (full DR) | Must stay explicit |
| Accessibility tested | A11Y docs | Code a11y only | PARTIAL | Docs already say TESTING_REQUIRED — OK |

---

## Production Blockers

| ID | Blocker | Evidence | Required Action | Owner Type | Status |
| -- | ------- | -------- | --------------- | ---------- | ------ |
| B1 | Terraform / private networking | empty `infrastructure/terraform` | Author & apply IaC | Infra | OPEN |
| B2 | Secrets manager | no Vault code | Bind OCI Vault / approved manager | SecOps | OPEN |
| B3 | Prod backups + alerts | local-only scripts | Managed backups + alert on failure | Ops | OPEN |
| B4 | Email when verification required | no transport | Provider + templates | Eng | OPEN / risk-accept via flag |
| B5 | Dependency audit soft-fail | `ci.yml` | Triage → hard-fail critical | Eng | OPEN |
| B6 | Full Double Ratchet (policy) | Gate 1 | libsignal or accept X3DH-v1 | Crypto | OPEN / risk-accept |
| B7 | Push + WebRTC product gaps | stubs / no RTC | Adapters + client media | Eng | OPEN (product) |

---

## E2EE / Trust Boundary Findings (M)

- Server path **does not** store or log message plaintext under tested sentinels (**PASS**).
- Residual risks outside server E2EE boundary: endpoint compromise, screenshots, social engineering, Bearer token XSS on web, extractable web keys, incomplete DR FS properties.
- Admin plane is metadata-only by design (**PASS** in tests).

---

## Implementation Roadmap (recommended order)

### Batch 0 — P0/P1 production gates
1. Terraform/OCI private networking + evidence dump  
2. Vault/secrets manager + rotate JWT/DB/Redis/TURN  
3. Managed Postgres backups + restore drill + failure alerts  
4. Email provider OR formal risk-accept for unverified accounts  

### Batch 1 — Product completeness
5. FCM/APNs/Web Push adapters in worker  
6. WebRTC client using TURN credentials  
7. Mobile chat/connect parity + offline outbox  

### Batch 2 — Crypto / admin hardening
8. Gate 1 Double Ratchet (libsignal) + durable session store  
9. Admin MFA enforcement + `actor_admin_id`  
10. Fail-closed app lock; web key wrapping  

### Batch 3 — Quality / supply chain
11. Hard-fail `pnpm audit` critical/high after triage  
12. Playwright E2E + axe CI  
13. Auth/WS performance harness  
14. Remove `.env.test` secrets from git history if policy requires  

---

## Confirmed Implemented (C)

Evidence-backed:

- Monorepo foundation, config schema, migrations 001–004  
- Auth session model (argon2, refresh reuse detection, RL)  
- Devices + public prekey distribution  
- Couple one-partner invariant  
- Ciphertext messaging + sync + media + snaps  
- Local-only link preview (SSRF-safe)  
- Presence/typing (Redis) + authenticated WS fan-out  
- Blocks/reports  
- Web security headers baseline  
- Admin RBAC + step-up + maintenance  
- Security sentinel suite Modules 16–42 (**64/64**)  
- Worker job skeleton (expiry/GC/deletion)  

## Partially Implemented (D)

- Email verification, profiles, voice UX, stickers/reactions UI  
- Push delivery, WebRTC media, privacy lock strength  
- Mobile security/offline/UX parity  
- Observability alerts, CI audit policy, performance  
- OCI compose deploy without IaC  
- Local backup without prod proof  
- Accessibility without automation  

## Missing / Not Implemented (E)

- Terraform / Kubernetes manifests  
- Vault binding  
- FCM/APNs/Web Push SDKs  
- Client `RTCPeerConnection`  
- axe/Lighthouse CI  
- E2E suite (`tests/e2e` empty)  
- Admin MFA challenge  
- Production alert rules  

## Blocked (F)

- **Full Double Ratchet (libsignal Gate 1)** — protocol work incomplete by design comments  
- **Production IaC claim** — blocked until Terraform (or equivalent) exists  

## Not Verified (G)

- Live OCI NSG/IAM/TLS/DNS inventory from console  
- Production backup restore drill  
- Production alerting  
- Production email deliverability  
- Production-scale load  
- External accessibility / pen-test  
- Object-storage bucket public-block in OCI  

## Broken (H)

- None at module level in this audit.  
- Security suite is **BROKEN only when API is not running** (environment dependency) — not an application defect.

---

## Final Status

| Dimension | Status |
| --------- | ------ |
| APPLICATION STATUS | **PASS WITH CONDITIONS** |
| SECURITY STATUS | **PASS WITH CONDITIONS** (app E2EE/authz strong; crypto Gate 1 + web token XSS residual) |
| INFRASTRUCTURE STATUS | **NOT VERIFIED** / **PARTIAL** (compose present; Terraform **NOT IMPLEMENTED**) |
| OPERATIONS STATUS | **NOT VERIFIED** (backups/alerts/Vault) |
| TESTING STATUS | **PASS WITH CONDITIONS** (64/64 security; no E2E/axe/load) |
| PRODUCTION STATUS | **PASS WITH CONDITIONS** |

### Exact production label

```text
PASS WITH CONDITIONS
```

**Evidence:** Strong application/security test evidence on commit `1e734bde…`; production IaC, Vault, managed backups/alerts, and email transport remain open or risk-accepted. Do not equate with unqualified READY or “secure.”

---

## Appendix — Secret audit (redacted)

| Finding | Status |
| ------- | ------ |
| `.env` local (gitignored) | Present on disk — **FOUND — REDACTED** (not printed) |
| `.env.test` **tracked in git** | Test secrets — **FOUND — REDACTED** (test-only values) |
| `.ssh/` key on disk (gitignored) | **FOUND — REDACTED** |
| `.signing/` keystore (gitignored) | **FOUND — REDACTED** |
| Build script keystore password string | Local default in script — treat as weak |
| AWS/OCI production keys in repo | Not found in source search this audit |

---

*End of comprehensive implementation status audit.*
