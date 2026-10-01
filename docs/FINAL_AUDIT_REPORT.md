# Quepii Final Audit Report

**Title:** Final system audit (Modules 01–42)  
**Purpose:** Evidence-backed production assessment — not a claim of absolute security.  
**Scope:** Full repository as of 2026-10-01  
**Last reviewed:** 2026-10-01  
**Source of truth:** code, migrations, CI, tests, docs  
**Implementation status:** Final gate complete as audit; production **READY WITH CONDITIONS**  
**Known limitations:** No external penetration test, compliance certification, or live OCI inventory was performed as part of this audit.

---

## 1. Executive Summary

Quepii implements a **client-centric E2EE** couples messenger with a minimal-trust Fastify backend, PostgreSQL ciphertext storage, Redis ephemeral coordination, object-storage ciphertext, authenticated WebSockets, admin metadata plane, and automated security regression (**64/64**). Local backup restore is validated. **Live OCI networking/IAM/TLS/DNS are NOT VERIFIED** (Terraform empty).  

**PRODUCTION STATUS: READY WITH CONDITIONS**

Do not interpret this as “unhackable” or “zero risk.”

---

## 2. Audit Scope

* Modules 01–42 implementation vs authoritative specs  
* API (~88 routes), DB schema, web/mobile clients  
* Trust boundaries, E2EE sentinel `QUEPII_FINAL_AUDIT_PRIVATE_SENTINEL_42_12345`  
* CI/CD, backups, admin, a11y/docs as implemented  
* Explicitly **out of scope:** paid third-party pen-test, SOC2, live OCI console access

---

## 3. Architecture Reviewed

```text
CLIENT (plaintext, keys, encrypt/decrypt)
   → ciphertext over TLS
BACKEND (authz, routing, ciphertext persist, metadata)
   → PostgreSQL / Redis / Object Storage
ADMIN (separate principals, metadata only)
```

---

## 4. Module 01–42 Status Matrix

| # | Module | Status | Evidence | Tests | Security | Docs | Limitations |
| - | ------ | ------ | -------- | ----- | -------- | ---- | ----------- |
| 01 | Foundation | PERFECT* | monorepo | unit | error contract | README | — |
| 02 | Configuration | PERFECT* | loadConfig | config tests | fail-closed prod | env examples | Vault ops |
| 03 | Database | PERFECT* | migrations | integ | couple unique | DATABASE_SPEC | prod pool |
| 04 | Authentication | NEEDS_PERFECTION | auth routes | security | refresh reuse | — | reset/WebAuthn |
| 05 | Account/Profile | PERFECT* | /v1/me | security | mass-assign safe | — | profile media |
| 06 | Devices | NEEDS_PERFECTION | devices | security | revoke | DEVICE_MODEL | — |
| 07 | Crypto identity | NEEDS_PERFECTION | prekeys | security | OTP consume | CRYPTO | Gate 1 |
| 08 | E2EE sessions | NEEDS_PERFECTION | X3DH v1 | security | ciphertext path | CRYPTO | Double Ratchet BLOCKED |
| 09 | Couple connection | NEEDS_PERFECTION | invite/redeem | security | invariant | — | — |
| 10 | Messaging | NEEDS_PERFECTION | messages | security | idempotent | — | — |
| 11 | Sync | NEEDS_PERFECTION | sync cursors | security | opaque cursor | — | — |
| 12 | Media | NEEDS_PERFECTION | media routes | security | ciphertext | STORAGE | — |
| 13 | Voice notes | NEEDS_PERFECTION | media type | security | same path | — | UX thin |
| 14 | Stickers/reactions | NEEDS_PERFECTION | stickers | security | authz | — | — |
| 15 | Snaps | NEEDS_PERFECTION | snaps | security | open race | — | — |
| 16 | Social links | NEEDS_PERFECTION | local_only | security | no SSRF fetch | — | — |
| 17 | Presence/typing | NEEDS_PERFECTION | Redis/WS | security | couple scope | — | — |
| 18 | Notifications | PARTIAL | outbox | security | no plaintext | — | FCM/APNs |
| 19 | Calling | NEEDS_PERFECTION | signaling | security | couple authz | — | media UI |
| 20 | Privacy/app lock | NEEDS_PERFECTION | PrivacyShield | manual | blur/lock | — | biometrics |
| 21 | Web security | NEEDS_PERFECTION | CSP/helmet | security | Bearer XSS residual | WEB_SECURITY | cookies |
| 22 | Mobile security | NEEDS_PERFECTION | SecureStore | unit | deep links | MOBILE | FLAG_SECURE |
| 23 | Offline | NEEDS_PERFECTION | outbox IDB | manual | ciphertext queue | — | — |
| 24 | Block/report | NEEDS_PERFECTION | blocks/reports | security | partner scope | — | — |
| 25 | Realtime | NEEDS_PERFECTION | hub/WS | security | revoke/RL | — | scale ops |
| 26 | API security | NEEDS_PERFECTION | RL/UUID | security | no-store | API_SECURITY | — |
| 27 | Backend security | NEEDS_PERFECTION | no shell | security | parameterized SQL | BACKEND | Redis AUTH |
| 28 | Storage security | NEEDS_PERFECTION | signed URLs | security | IDOR | STORAGE | bucket policy |
| 29 | Observability | NEEDS_PERFECTION | Pino/events | security | redact | OBSERVABILITY | OTel/alerts |
| 30 | Background jobs | NEEDS_PERFECTION | worker | worker+sec | SKIP LOCKED | JOBS | providers |
| 31 | Testing | NEEDS_PERFECTION | suite | 64/64 | sentinels | TESTING | E2E CI |
| 32 | Performance | PARTIAL | baseline script | sync limits | — | PERF | load unknown |
| 33 | CI/CD | NEEDS_PERFECTION | ci.yml | gitleaks | audit soft-fail | CI_CD | SHA pins |
| 34 | OCI | PARTIAL | compose/Docker | container | target arch | OCI | **Terraform empty** |
| 35 | Backup/DR | NEEDS_PERFECTION | scripts | RESTORE_OK | ciphertext backups | DR | prod drill |
| 36 | Admin | NEEDS_PERFECTION | admin module | 36–40 | RBAC/step-up | ADMIN | MFA |
| 37 | UX/UI | NEEDS_PERFECTION | web routes | manual | no dang.HTML | UX | call/media |
| 38 | Accessibility | NEEDS_PERFECTION | a11y CSS/labels | manual | — | A11Y | axe CI |
| 39 | Documentation | NEEDS_PERFECTION | index | — | matches code | INDEX | keep sync |
| 40 | Security validation | NEEDS_PERFECTION | SVR | suite | findings | SVR | ext pen-test |
| 41 | Production readiness | NEEDS_PERFECTION | checklists/IR/env | smoke+restore | gates | 41–42 report | OCI/Vault |
| 42 | Final audit | NEEDS_PERFECTION | this report | 64/64 | matrix | FINAL | residual |

\*PERFECT = for current milestone scope, not absolute perfection.

---

## 5. Functional Verification

Core web journey (register → device → connect → E2EE message → settings) works against live API in security tests. Media/call/push **PARTIAL**. Mobile APK pipeline exists; full native feature parity PARTIAL.

## 6. Authentication Verification

PASS WITH CONDITIONS — Argon2, device-bound JWT, refresh rotation/reuse detection, logout-all. Password reset / WebAuthn incomplete. Email verification auto-required in staging/production when unset.

## 7. Authorization Verification

PASS — IDOR tests across media/devices/reports/calls; admin separate audience; mass-assignment blocked. Authorization matrix (observed):

| Resource | Anon | User | Partner | Admin (support) | Read-only admin |
| -------- | ---: | ---: | ------: | --------------: | --------------: |
| Own account | ✗ | ✓ | n/a | metadata ✓ | metadata ✓ |
| Other account | ✗ | ✗ | limited presence | metadata ✓ | metadata ✓ |
| Own device | ✗ | ✓ | ✗ | read ✓ / write sec+ | read ✓ |
| Other device | ✗ | ✗ | ✗ | revoke (sec+) | read ✓ |
| Own/partner messages plaintext | ✗ | client only | client only | ✗ | ✗ |
| Message ciphertext envelopes | ✗ | owner/partner sync | ✓ | ✗ | ✗ |
| Couple metadata | ✗ | ✓ | ✓ | read ✓ | read ✓ |
| Security events (own) | ✗ | ✓ | ✗ | admin list ✓ | ✓ |
| Admin configuration | ✗ | ✗ | ✗ | role-gated | read flags/ops |

## 8. E2EE Verification

PASS for current X3DH/seal path — final sentinel absent from API/DB encodings/Redis outbox/metrics. Server does not decrypt.

## 9. Cryptographic Verification

PASS WITH CONDITIONS — `@quepii/crypto` X3DH v1; no hardcoded production keys found. Full Double Ratchet **BLOCKED** (Gate 1). Placeholder `UnconfiguredProtocol` fail-closed.

## 10. Web Security Verification

PASS WITH CONDITIONS — React text rendering, CSP/helmet, CORS allowlist. Residual: Bearer tokens accessible to JS; HttpOnly cookie migration open.

## 11. Mobile Security Verification

PASS WITH CONDITIONS — SecureStore wrappers, deep-link allowlist, cleartext disabled. Residual: screenshot/FLAG_SECURE, local signing password hygiene.

## 12. API Security Verification

PASS — auth fail-closed, Zod validation, RL, size limits, sanitized errors, UUID path validation. ~88 routes inventoried.

## 13. Storage Security Verification

PASS WITH CONDITIONS — ciphertext objects + authz downloads. Production private bucket policy NOT VERIFIED.

## 14. Realtime Verification

PASS — WS JWT handshake, revoke closes connections, rate limits. Scale under load NOT VERIFIED.

## 15. Calling Verification

PASS WITH CONDITIONS — signaling couple-scoped; TURN credentials short-lived when configured. Media quality/UI thin.

## 16. Privacy Verification

PASS WITH CONDITIONS — app lock/blur; notification privacy modes; deletion jobs. Screenshots/OS compromise residual.

## 17. Administration Verification

PASS WITH CONDITIONS — separate admins, RBAC, step-up, audit, maintenance, no plaintext. MFA not enforced.

## 18. Accessibility Verification

PASS WITH CONDITIONS — skip link, labels, chat log, reduced motion. Automated axe/SR matrix TESTING_REQUIRED.

## 19. Performance Verification

PARTIAL — baseline script + sync limit tests. Production load/WS fan-out NOT VERIFIED.

## 20. CI/CD Verification

PASS WITH CONDITIONS — gitleaks, frozen lockfile, unit/integ/security, Docker non-root. `pnpm audit` soft-fail; action SHA-pinning incomplete; branch protection NOT VERIFIED.

## 21. OCI Verification

**NOT VERIFIED / BLOCKED for IaC** — `infrastructure/terraform` and `kubernetes` empty. Compose + Caddy examples and APK publish script exist only.

## 22. Backup Verification

PASS (local) — dumps + sha256; contents are metadata + ciphertext. Production managed backups NOT VERIFIED.

## 23. Disaster Recovery Verification

PASS WITH CONDITIONS — RTO/RPO targets in DR runbook; local `RESTORE_OK` 1s (2026-10-01 revalidated). Production drill NOT VERIFIED.

## 24. Observability Verification

PASS WITH CONDITIONS — structured logs with redaction; privacy-safe metrics. Dashboards/alerts/OTel NOT VERIFIED.

## 25. Documentation Verification

PASS WITH CONDITIONS — docs match implementation for admin/E2EE/CI; root `PRODUCTION_READINESS_REPORT.md` historically stale (superseded by this audit + Module 41 docs). Index updated.

## 26. Threat Model Coverage

| Threat | Attack Surface | Mitigation | Test | Evidence | Residual Risk |
| ------ | -------------- | ---------- | ---- | -------- | ------------- |
| Account takeover | Auth | Argon2, RL, verify | security | auth tests | phishing, reset gap |
| Session theft | Tokens | TTL, revoke, rotation | security | refresh reuse | XSS→Bearer |
| Device compromise | Client | revoke, SecureStore | security | revoke tests | malware |
| E2EE compromise | Crypto | client crypto | sentinels | 26–42 | Gate 1 FS limits |
| IDOR | API | service authz | idor suite | pass | new routes |
| Couple isolation bypass | Connection | DB+tx | race tests | pass | extreme races Med |
| Storage exposure | S3 | authz URLs | media IDOR | pass | public bucket misconfig |
| XSS | Web | React/CSP | review | pass | token theft |
| SSRF | Links | local_only | security | pass | — |
| Admin compromise | Admin | RBAC/step-up | 36–40 | pass | no MFA |
| WS abuse | Realtime | auth/RL | 25 | pass | flood at edge |
| WebRTC abuse | Calls | couple authz | 19 | pass | TURN secrets |
| Backup exposure | DR | separate creds (req) | local restore | pass local | ops |
| Supply chain | CI | lockfile/gitleaks | CI | partial | audit soft-fail |
| Infra compromise | OCI | private net (req) | — | NOT VERIFIED | **high until IaC** |

## 27. Security Findings

See §§28–31. No new P0 code defects in Modules 41–42 automated validation.

## 28. P0 Findings

*None confirmed in application code this audit.*

## 29. P1 Findings

| ID | Finding | Component | Evidence | Impact | Required fix | Blocking? | Status |
| -- | ------- | --------- | -------- | ------ | ------------ | --------- | ------ |
| F41-01 | Production OCI IaC absent | Infrastructure | empty terraform/ | Public exposure risk if ad-hoc deploy | Commit/apply NSG/private services | YES | OPEN |
| F41-02 | Prod secrets manager not verified | Secrets | no Vault binding in repo | Credential leak/blast radius | OCI Vault + rotation | YES | OPEN |
| F41-03 | Prod backup/alert pipeline not verified | DR/Obs | local-only RESTORE_OK | Data loss / silent backup fail | Managed backups + alerts | YES | OPEN |
| F04-01 | Email transport for verification | Auth | REQUIRE_EMAIL_VERIFICATION | Accounts unverifiable in prod | Wire OTP/email provider | YES* | OPEN |

\*Blocking when email verification enabled (default staging/production).

## 30. P2 Findings

| ID | Finding | Status |
| -- | ------- | ------ |
| A36-01 | Admin MFA/WebAuthn not enforced | OPEN |
| A40-01 | Double Ratchet incomplete | BLOCKED Gate 1 |
| A21-01 | Bearer tokens in web JS | OPEN |
| A33-01 | pnpm audit continue-on-error | OPEN |
| A18-01 | Push providers not wired | OPEN |
| A32-01 | Load testing incomplete | OPEN |

## 31. P3 Findings

| ID | Finding | Status |
| -- | ------- | ------ |
| A29-01 | Metrics endpoint publicly reachable | OPEN (network-restrict) |
| A38-01 | No axe CI | OPEN |
| A36-03 | No actor_admin_id column | OPEN |
| Seed passwords in seed.ts | OPEN (blocked in production NODE_ENV) |

## 32. Production Blockers

1. OCI private networking / IaC evidence  
2. Production secret management + unique strong secrets  
3. Production backups + restore drill + backup-failure alerts  
4. Working email/OTP path for verification (or explicit risk acceptance to disable)  
5. Critical dependency CVEs if any become exploitable (monitor audit)

## 33. Residual Risks

Endpoint malware, screenshots, malicious partner, social engineering, physical observation, misconfigured cloud IAM, incomplete forward secrecy until Double Ratchet, admin password-only auth.

## 34. Known Limitations

* E2EE does not protect compromised clients/OS/browsers  
* Redis is ephemeral — acceptable loss on failure  
* Backups cannot recover plaintext without client keys  
* No external pen-test evidence in this repository  

## 35. Required Remediation

1. Apply OCI Terraform (VCN, NSG, private DB/Redis, LB TLS)  
2. Vault-inject secrets; rotate bootstrap admin  
3. Schedule backups; quarterly restore drills  
4. Wire alerts (ready, 5xx, outbox, backup)  
5. Ship admin MFA before broad admin use  
6. Continue Gate 1 crypto roadmap  
7. Hard-fail CI on critical advisories after triage  

## 36. Final Evidence Matrix

| Claim | Evidence |
| ----- | -------- |
| Security suite green | `64/64` pass 2026-10-01 |
| Final sentinel clean | modules-41-42.test.ts |
| Local restore | `RESTORE_OK` elapsed_seconds=1 |
| Smoke | `SMOKE_OK` |
| Admin no plaintext | modules-36-40 + admin service |
| Couple invariant | DB + concurrent redeem tests |
| OCI production verified | **FALSE — NOT VERIFIED** |

---

## 39. Final Production Status

```text
PRODUCTION STATUS: READY WITH CONDITIONS
```

### Evidence supporting readiness of the application layer

* E2EE boundary tests (multiple sentinels)  
* Authn/authz/IDOR/admin RBAC regression  
* Local DR restore success  
* CI security gates (gitleaks + security tests)  

### Conditions (owner / action / risk)

| Condition | Owner | Action | Risk if skipped |
| --------- | ----- | ------ | --------------- |
| OCI IaC + private services | Ops | Apply Terraform/NSG | Internet-exposed data plane |
| Vault secrets | Ops | Inject/rotate | Secret sprawl |
| Prod backups + alerts | Ops | Enable + page on fail | Unrecoverable loss |
| Email/OTP transport | Eng | Provider adapter | Unverified accounts |
| Admin MFA | Eng | WebAuthn/TOTP | Admin takeover |
| Gate 1 crypto (optional accept) | Crypto | Roadmap or accept FS limits | Forward secrecy gap |

---

## Endpoint / user-layer limitations (mandatory disclosure)

Even correct E2EE cannot protect against compromised devices, malware, compromised OS/browser, stolen unlocked devices, screen recording, screenshots, external cameras, malicious recipients, social engineering, credential theft, or physical observation.
