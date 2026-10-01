# Quepii — Security Validation Report (Modules 36–40)

**Title:** Adversarial security validation  
**Purpose:** Evidence-based assessment of authentication, authorization, E2EE boundary, admin, and related surfaces.  
**Scope:** Modules 01–40 as implemented in this repository on 2026-10-01.  
**Last reviewed:** 2026-10-01  
**Source of truth:** `apps/api/tests/security/**`, admin/auth/media/ws modules, threat docs  
**Implementation status:** NEEDS_PERFECTION — validated with automated security suite; not a formal penetration test.  
**Known limitations:** No external red-team engagement; OCI live NSG verification UNKNOWN; mobile runtime instrumentation limited.

---

## Executive Summary

Quepii maintains a **client-centric E2EE** model: the API stores and routes ciphertext envelopes; admin tooling uses separate principals and does not expose message plaintext. Automated security tests (including Modules 36–40) exercise IDOR, couple isolation, admin RBAC/step-up, maintenance gating, and plaintext sentinels.

**Do not interpret this report as “fully secure.”** Residual risks remain (endpoint compromise, screenshots, ops misconfiguration, incomplete MFA/WebAuthn for admins).

---

## Scope

* Authentication & sessions  
* Authorization / IDOR / couple isolation  
* E2EE boundary (sentinel `QUEPII_SECURITY_VALIDATION_PRIVATE_SENTINEL_36_40_12345`)  
* Admin RBAC, step-up, audit  
* API / WS / storage hardening (prior modules)  
* Web XSS surface (static review)  
* Supply chain / secrets (CI gitleaks; `.env.example` only)

---

## Architecture Reviewed

```text
CLIENT (plaintext + keys)
  → E2EE boundary
  → API (JWT / admin JWT, ciphertext)
  → PostgreSQL / Redis / object storage
```

Admin audience `quepii-admin` is distinct from user audience `quepii-api`.

---

## Threat Model Coverage

| Threat | Attack surface | Mitigation | Implementation | Test | Evidence | Residual risk |
| ------ | -------------- | ---------- | -------------- | ---- | -------- | ------------- |
| Account takeover | Auth API | Argon2, RL, device-bound JWT | auth modules | security suite | auth-account tests | Password reset incomplete |
| IDOR | Resource IDs | Service authz + UUID parse | routes/services | idor + 26–30 | pass | New routes need coverage |
| Couple isolation | Connection APIs | DB constraints + service checks | connection | modules-36-40 | pass | Race under extreme load Med |
| Plaintext server | Messages/media | Ciphertext-only API | messages/media | sentinels 26–40 | pass | Client compromise |
| Admin privilege abuse | `/v1/admin/*` | Separate principals, RBAC, step-up | admin/* | modules-36-40 | pass | No WebAuthn MFA yet |
| Session theft | Bearer tokens | Short TTL, revocation | auth middleware | revoke tests | pass | XSS → token (web) Med |
| Storage enum | Signed URLs | Authz + TTL | media | prior IDOR | pass | Bucket policy ops |
| WS abuse | Hub | Auth + RL + revoke | hub.ts | 21–25/25 | pass | Fan-out scale |
| Supply chain | npm/CI | lockfile, gitleaks, Dependabot | ci.yml | CI | partial | CVE triage ongoing |

---

## Findings by Area

### Authentication
* Login/register rate limited; refresh rotation with reuse detection (prior modules).  
* Admin sessions 15m TTL; logout revokes session.  
* **P2:** Admin MFA/WebAuthn enrollment not implemented (`mfa_required` flag present, enforcement incomplete).

### Authorization
* User JWT cannot call admin routes (401).  
* Support cannot suspend/revoke; read-only cannot mutate.  
* Mass-assignment on `/v1/me` cannot set `role`.  
* **No P0 IDOR** found in this pass for admin/account metadata paths.

### E2EE
* Sentinel plaintext absent from API response, DB ciphertext encodings, push outbox, admin account metadata.  
* Server does not decrypt user messages.

### Cryptographic
* X3DH/seal path via `@quepii/crypto`; no homegrown algorithms introduced in 36–40.  
* Full Double Ratchet still BLOCKED on Gate 1 (documented).

### API / Web / Mobile / Storage / Realtime / WebRTC
* Covered primarily by prior module tests (26–35).  
* Web: no `dangerouslySetInnerHTML` in app routes audited.  
* Mobile: SecureStore wrappers; native FLAG_SECURE residual.

### Admin
* RBAC + step-up enforced server-side.  
* Maintenance blocks user API; admin/health allowed.  
* Device revoke audited and invalidates device sessions.  
* **P2:** No dedicated admin frontend; API misuse relies on token secrecy.  
* **P3:** Audit actor fields store `admin_id` in metadata rather than dedicated `actor_admin_id` column.

### Infrastructure / Supply chain / Backup
* OCI IaC not fully committed — residual UNKNOWN.  
* Backups contain ciphertext + metadata; restore drill documented in Module 35.  
* gitleaks in CI; no production secrets in `.env.example`.

### Privacy / Logging
* Pino redaction + audit metadata sanitization.  
* Admin dashboards explicitly metadata-only.

### Race / Rate limits
* One-partner concurrency covered in DB integrity tests.  
* Admin login rate limited (10/min).  
* Global/auth RL from config.

---

## Severity Register

### P0 — Critical production blockers
*None identified in automated Module 36–40 validation.*

### P1 — High-risk production blockers
*None newly confirmed in this pass.* Prior residual: production Redis AUTH/TLS and private bucket policies must be verified in deploy (ops), not code regressions.

### P2 — Important
| ID | Finding | Impact | Status |
| -- | ------- | ------ | ------ |
| A36-01 | Admin MFA/WebAuthn not enforced despite `mfa_required` | Stolen password → admin session | OPEN |
| A36-02 | Bearer admin tokens in clients/tools | XSS/leak → privileged API | OPEN (mitigate with short TTL + step-up) |
| A40-01 | Double Ratchet incomplete | Forward secrecy limits | BLOCKED Gate 1 |
| A34-01 | OCI NSG/Terraform UNKNOWN | Network exposure risk if misdeployed | OPEN (ops) |

### P3 — Hardening
| ID | Finding | Status |
| -- | ------- | ------ |
| A36-03 | Dedicated `actor_admin_id` on audit_events | OPEN |
| A38-01 | Automated a11y gate absent from CI | OPEN |
| A37-01 | Call/media UX thin — not security bypass | OPEN |

---

## Automated Test Results

```text
pnpm --filter @quepii/api test:security
```

Includes `modules-36-40.test.ts`:

* normal user → admin denied  
* support → mutation denied  
* read-only → mutation denied  
* security_admin mutation without step-up denied; with step-up succeeds  
* revoked admin session denied  
* device revoke + audit + user token rejected  
* maintenance mode 503 for users; admin/health allowed  
* E2EE sentinel boundary vs DB/Redis/admin  
* role forgery via `/v1/me` fails to grant admin  
* couple isolation against third-party join  

**Result:** `59/59 pass` (2026-10-01), including nine Module 36–40 cases.

---

## Manual Test Results

* Static review of admin routes, maintenance gate, chat a11y labels.  
* Full browser keyboard/screen-reader matrix: TESTING_REQUIRED.

---

## Residual Risks & Known Limitations

* Compromised client OS, malware, screenshots, malicious partner  
* Admin password-only auth until MFA shipped  
* Incomplete mobile E2E security automation  
* Infrastructure controls depend on deployment evidence  

## Production Blockers

* Confirm Redis AUTH/TLS + private object storage in target environment  
* Confirm admin bootstrap secrets rotated and not committed  
* Prefer enabling MFA before broad admin access in production  

## Recommended Remediation

1. Implement admin WebAuthn/TOTP and require step-up MFA for `STEP_UP_PERMISSIONS`.  
2. Add Playwright a11y + admin negative E2E.  
3. Commit/apply OCI NSG Terraform and attach evidence.  
4. Continue Gate 1 crypto roadmap without weakening E2EE for support.
