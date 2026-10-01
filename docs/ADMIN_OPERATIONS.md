# Quepii — Administration & Operations

**Title:** Admin operations model  
**Purpose:** Describe the privileged admin surface, RBAC, step-up auth, and E2EE boundaries for operators.  
**Scope:** Module 36 — server-side admin APIs, maintenance, feature flags, audit.  
**Last reviewed:** 2026-10-01  
**Source of truth:** `apps/api/src/modules/admin/*`, `database/migrations/004_modules_36_admin.sql`  
**Implementation status:** NEEDS_PERFECTION  
**Known limitations:** WebAuthn/MFA enrollment UI not shipped; admin UI console is API-first; bootstrap creates a single initial SUPER_ADMIN.

---

## Architecture

Admin principals are **separate** from end-user accounts (`admin_accounts` / `admin_sessions`). Elevating a user row’s fields cannot grant admin access. Admin JWTs use audience `quepii-admin` and short TTL (15 minutes).

```text
Admin password login
  → admin_sessions (no step-up yet)
  → read endpoints (role + permission)
  → POST /v1/admin/auth/step-up (password re-auth)
  → privileged mutations
  → audit_events
```

Admins never receive:

* message plaintext
* private keys / session secrets
* media plaintext
* decrypted conversation content

---

## Roles & permissions

| Role | Typical access |
| ---- | -------------- |
| `super_admin` | All permissions |
| `security_admin` | Security events, accounts/devices write, sessions, audit, ops read |
| `operations_admin` | Ops dashboard, jobs read, flags, maintenance, audit |
| `support_admin` | Account/device/security **read**, ops/audit read — **no writes** |
| `read_only_admin` | Dashboards/reports read only |

Fine-grained permissions are enforced in `requirePermission()` (`apps/api/src/modules/admin/rbac.ts`). Mutations in `STEP_UP_PERMISSIONS` require a valid `step_up_until` on the admin session.

---

## Authentication

* `POST /v1/admin/auth/login` — rate limited; returns admin access token  
* `POST /v1/admin/auth/step-up` — password re-auth for dangerous ops  
* `POST /v1/admin/auth/logout` — revokes admin session  

Bootstrap (dev/staging only when table empty):

```text
ADMIN_BOOTSTRAP_EMAIL
ADMIN_BOOTSTRAP_PASSWORD   # >= 16 characters
```

---

## Key endpoints

| Method | Path | Permission | Step-up |
| ------ | ---- | ---------- | ------- |
| GET | `/v1/admin/ops/dashboard` | `ops:read` | no |
| GET | `/v1/admin/security/events` | `security:read` | no |
| GET | `/v1/admin/audit/events` | `audit:read` | no |
| GET | `/v1/admin/accounts/:userId` | `account:read` | no |
| POST | `/v1/admin/accounts/:userId/suspend` | `account:write` | yes |
| POST | `/v1/admin/accounts/:userId/restore` | `account:write` | yes |
| POST | `/v1/admin/devices/:deviceId/revoke` | `device:write` | yes |
| GET | `/v1/admin/feature-flags` | `flags:read` | no |
| PATCH | `/v1/admin/feature-flags/:key` | `flags:write` | yes |
| POST | `/v1/admin/maintenance` | `maintenance:write` | yes |

Account metadata responses include status, devices (platform/name/status), session counts — **not** messages or ciphertext.

---

## Maintenance mode

`system_settings.maintenance_mode` is enforced by `maintenanceGate` on all non-health / non-admin routes. Health and admin routes remain available so operators can restore service. Enabling/disabling is audited.

---

## Feature flags

Server-controlled rows in `feature_flags` (e.g. `calls_enabled`, `snaps_enabled`, `link_preview_enabled`). Flags must not bypass authz or E2EE. Changes are audited.

---

## Couple invariant

Admin tools do **not** create partner relationships. Support may inspect `active_connection_id` metadata only. Repair of connections must go through product connection APIs / DB constraints that preserve one active partner.

---

## Audit

Privileged actions write to `audit_events` via `recordAuditEvent` with metadata sanitization (tokens/passwords/ciphertext redacted).

---

## Tests

`apps/api/tests/security/modules-36-40.test.ts` covers user→admin denial, RBAC, step-up, revocation, maintenance, and E2EE boundary against admin surfaces.
