# Quepii — Release Go-Live Checklist

**Title:** Production go-live gate  
**Purpose:** Evidence-backed checklist before exposing Quepii to production users.  
**Scope:** Module 41  
**Last reviewed:** 2026-10-09  
**Current gate:** NOT READY for public launch. See `docs/PRODUCTION_READINESS_MASTER_AUDIT.md`. Rows below were not re-executed on 2026-10-09.  
**Source of truth:** repository + ops evidence  
**Implementation status:** Living checklist  
**Known limitations:** Live OCI items marked NOT VERIFIED until IaC/ops evidence attached.

Legend: **PASS** | **PASS WITH CONDITIONS** | **BLOCKED** | **NOT VERIFIED** | **N/A**

| Area | Item | Status | Evidence | Owner | Blocking? |
| ---- | ---- | ------ | -------- | ----- | --------- |
| Architecture | E2EE ciphertext-only backend | PASS | messages/media services; sentinels | Eng | YES |
| Architecture | One active partner invariant | PASS | DB constraints + security tests | Eng | YES |
| Database | Migrations applied (001–004) | PASS | `pnpm db:migrate` | Eng | YES |
| Database | Indexes/FKs/unique partner | PASS | `001_initial_schema.sql` | Eng | YES |
| Database | Prod pool/timeouts tuned | NOT VERIFIED | ops | Ops | YES |
| Secrets | No prod secrets in git | PASS | gitleaks CI; empty examples | Eng | YES |
| Secrets | Vault / secret manager | NOT VERIFIED | ops | Ops | YES |
| Secrets | Env inventory documented | PASS | `PRODUCTION_ENV_INVENTORY.md` | Eng | NO |
| Auth | Register/login/refresh/revoke | PASS | security suite | Eng | YES |
| Auth | Email verification in prod | PASS WITH CONDITIONS | auto-on staging/prod; transport adapter TBD | Eng | YES* |
| E2EE | Plaintext not in DB/Redis/push | PASS | sentinels 26–42 | Eng | YES |
| E2EE | Full Double Ratchet | BLOCKED | Gate 1 / OD-001 | Crypto | COND** |
| API | Authz/IDOR/RL/headers | PASS | modules-26–42 tests | Eng | YES |
| API | Metrics network-restricted | NOT VERIFIED | `/v1/health/metrics` public today | Ops | NO |
| Web | CSP/Helmet/CORS | PASS WITH CONDITIONS | next.config + API helmet | Eng | YES |
| Web | HttpOnly cookie sessions | NOT IMPLEMENTED | Bearer in JS residual XSS risk | Eng | COND |
| Mobile | Release APK pipeline | PASS WITH CONDITIONS | android-release.yml | Eng | NO |
| Mobile | Signing secrets not in git | PASS WITH CONDITIONS | android gitignored; local weak password risk | Eng | YES |
| Mobile | FLAG_SECURE / CallKit | PARTIAL | docs | Eng | NO |
| Realtime | WS auth + revoke | PASS | modules-25 | Eng | YES |
| Calling | Signaling authz + TURN | PASS WITH CONDITIONS | TURN secrets prod-required | Eng | COND |
| Push | Provider adapters | PARTIAL | outbox only | Eng | COND |
| Admin | Separate principals + RBAC + step-up | PASS | modules-36 | Eng | YES |
| Admin | MFA/WebAuthn | NOT IMPLEMENTED | P2 A36-01 | Eng | COND |
| OCI | Terraform/NSG committed | BLOCKED | empty `infrastructure/terraform` | Ops | YES |
| OCI | Private DB/Redis/storage | NOT VERIFIED | docs only | Ops | YES |
| OCI | TLS + DNS prod | NOT VERIFIED | Caddy example; live unknown | Ops | YES |
| IAM | Least privilege runtime | NOT VERIFIED | — | Ops | YES |
| Health | `/health` `/ready` | PASS | health routes + smoke | Eng | YES |
| Observability | Safe metrics/logs | PASS WITH CONDITIONS | Pino redact; no OTel dashboards | Eng | COND |
| Alerts | 5xx/ready/backup wired | NOT VERIFIED | ops | Ops | YES |
| Backups | Script + local restore drill | PASS | `RESTORE_OK` 1s local | Eng | YES |
| Backups | Production managed backups | NOT VERIFIED | ops | Ops | YES |
| DR | RTO/RPO documented | PASS | DR runbook | Eng | NO |
| DR | Prod restore drill | NOT VERIFIED | local only | Ops | YES |
| Rollback | App image rollback | PASS WITH CONDITIONS | compose/CI digests | Ops | YES |
| Rollback | Migration down scripts | PASS WITH CONDITIONS | `.down.sql` exist; destructive forward-fix needed | Eng | COND |
| CI/CD | lint/type/unit/integ/security/gitleaks/docker | PASS WITH CONDITIONS | `pnpm audit` continue-on-error | Eng | YES |
| CI/CD | Branch protection / reviews | NOT VERIFIED | GitHub settings | Ops | YES |
| Smoke | `pnpm smoke` / `smoke:full` | PASS | scripts/smoke | Eng | NO |
| Privacy | Account deletion + jobs | PASS | deletion_jobs worker | Eng | YES |
| IR | Incident runbook | PASS | `INCIDENT_RESPONSE_RUNBOOK.md` | Eng | YES |
| UX | Core web journey | PASS WITH CONDITIONS | media/call polish PARTIAL | Eng | NO |
| A11y | WCAG-oriented web | PASS WITH CONDITIONS | no axe CI | Eng | NO |
| Docs | Index + final audit | PASS | docs/* | Eng | NO |
| Support | Admin metadata-only | PASS | ADMIN_OPERATIONS | Eng | YES |

\* Email verification requires a working mail/OTP transport in production.  
\*\* X3DH v1 ships; treat full Signal Double Ratchet as conditioned risk acceptance if launching before Gate 1.

---

## Go-live decision inputs

See `FINAL_AUDIT_REPORT.md` §39 and `MODULES_41_42_IMPLEMENTATION_REPORT.md`.
