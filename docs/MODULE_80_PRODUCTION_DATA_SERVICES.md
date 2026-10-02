# Module 80 — Production Database / Redis / Object Storage

## Status

| Capability | Status |
| ---------- | ------ |
| PostgreSQL private compose topology | CODE IMPLEMENTED (local/OCI compose intent) |
| Role separation SQL | CODE IMPLEMENTED (`database/roles/001_production_roles.sql`) |
| Redis auth + private net (compose) | CODE IMPLEMENTED |
| Object storage private buckets (TF intent) | CODE IMPLEMENTED · TERRAFORM VALIDATED |
| Managed OCI DB/Cache live | NOT VERIFIED · not migrated |
| Network probes (Internet → PG/Redis DENY) | NOT VERIFIED on OCI |
| App DSN via Vault (Module 79) | CODE IMPLEMENTED; PRODUCTION VERIFIED = NO |

## PostgreSQL

**Current architecture:** PostgreSQL in Docker (`quepii-postgres`) on private compose network for local and intended OCI single-VM deploy. Not automatically migrated to Autonomous DB.

| Control | Intent / evidence |
| ------- | ----------------- |
| Public access | DENY (no public publish in prod compose; local may publish for dev) |
| Auth | Password / URL from secrets |
| Roles | `quepii_app` (DML), `quepii_migrate` (DDL), `quepii_backup` (SELECT) |
| TLS | Prefer when managed DB; compose uses private network today |
| Migrations | Versioned under `database/`; migrate identity only |
| Monitoring | Health `/ready` + host metrics; deep OCI monitoring NOT VERIFIED |

Role SQL does **not** set passwords — passwords come from Vault/out-of-band `ALTER ROLE`.

## Redis

| Topic | Decision |
| ----- | -------- |
| Access | Private network + `requirepass` |
| Stores | Rate limits, WS pub/sub, push outbox, presence |
| Never stores | Message plaintext, E2EE private keys |
| Persistence | Ephemeral rebuild acceptable for presence/RL; job reclaim via DB SKIP LOCKED |
| Eviction | Prefer not evicting critical job keys; configure intentionally per env |

## Object storage

Target buckets (names):

* `quepii-<env>-media` — encrypted media ciphertext  
* `quepii-<env>-backups` — DB backup objects (separate IAM)  
* Temporary uploads — lifecycle expire abandoned uploads  

| Control | Rule |
| ------- | ---- |
| Public buckets | Forbidden |
| Access | App authz + short-lived signed URLs / IAM |
| SSE | Platform at-rest encryption ≠ application E2EE |
| Abuse | Size limits + upload rate limits (API Module 75) |

Terraform intent: `infrastructure/terraform/modules/data_services/`.

## Integration test (local)

| Path | Result |
| ---- | ------ |
| API → PostgreSQL (compose) | LOCAL TESTED (existing stack) |
| API → Redis | LOCAL TESTED (existing stack) |
| Secrets via OCI Vault → DSN | NOT VERIFIED |
| Internet → Postgres DENY | NOT VERIFIED (OCI) |

## E2EE boundary

Server-side storage of `messages.ciphertext` (bytea) and encrypted media objects does **not** grant decryption capability. Restores must preserve ciphertext-only semantics (Module 82).
