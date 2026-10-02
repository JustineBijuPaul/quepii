# Quepii — Infrastructure & OCI (Module 34)

**Updated:** 2026-10-01

## Current state

| Layer | Status | Evidence |
| ----- | ------ | -------- |
| Local compose (PG/Redis/MinIO) | Present | `docker-compose.yml` |
| Prod-oriented compose example | Present | `docker-compose.prod.example.yml` |
| API container | Present (non-root, healthcheck) | `infrastructure/docker/api.Dockerfile` |
| Worker container | Present | `infrastructure/docker/worker.Dockerfile` |
| Terraform foundation (Modules 76–77) | **Present; apply NOT VERIFIED** | `infrastructure/terraform/` (`enable_network_resources=false` by default) |
| IAM / Vault / data services (78–80) | **Intent modules; apply NOT VERIFIED** | `modules/{iam,vault,data_services}/` (`enable_resources=false`) |
| Backup + DR scripts (81–82) | **Local restore drilled** | `scripts/backup/`; see `MODULES_78_82_IMPLEMENTATION_REPORT.md` |
| K8s manifests | **Empty placeholders** | `infrastructure/kubernetes/` |
| Live OCI production topology | **UNKNOWN** from repo alone | APK publish script exists; full API stack IaC not checked in |

Do not invent OCI resource IDs. Treat production OCI as **PARTIAL / BLOCKED on IaC** until Resource Manager / Terraform is committed and applied.

## Target architecture

```text
                    INTERNET
                       |
                  OCI LB / DNS + TLS
                       |
              -------------------
              |                 |
          Web / CDN          API / WS
                                |
                  -----------------------
                  |          |          |
              Backend      Redis     Workers
                  |
          -------------------
          |                 |
      PostgreSQL       Object Storage (private)
          |
       Backups (separate credentials)
```

## Network segmentation (required for prod)

| From | To | Port | Notes |
| ---- | -- | ---- | ----- |
| Internet | LB | 443 | TLS only |
| LB | API | 3001 | Private subnet |
| API/Worker | PostgreSQL | 5432 | Private; no public IP |
| API/Worker | Redis | 6379 | Private + AUTH (+ TLS if available) |
| API/Worker | Object storage | 443 | Private bucket policies |

**Local compose publishes PG/Redis/MinIO ports for developer convenience — not production-safe.**

## Secrets

- Never bake into images (CI checks absence of `.env`)
- Use OCI Vault / sealed secrets / runtime env injection
- Separate backup credentials from app runtime (Module 35)

## Redis / PostgreSQL hardening checklist

- [ ] Private VCN only  
- [ ] Redis `requirepass` / ACL (see prod compose example)  
- [ ] TLS where supported  
- [ ] Least-privilege DB role (no superuser for app)  
- [ ] Automated backups (Module 35)

## Object storage

- MinIO init sets `anonymous none` for local buckets  
- Production: private OCI Object Storage; short-lived signed URLs; no permanent client credentials  

## Horizontal scaling

- WS fan-out via Redis pub/sub — avoid authoritative in-memory session maps  
- Sticky sessions optional  

## Monitoring / alerts (ops)

Application exposes `/health`, `/ready`, `/v1/health/metrics`. Wire to OCI Monitoring / Prometheus. Alert on ready failures, push outbox depth, RSS, worker dead-letters. Full dashboards remain ops follow-up.

## Infrastructure security tests (local evidence)

| Check | Result |
| ----- | ------ |
| MinIO anonymous none | Configured in compose init |
| API container non-root | Dockerfile `USER quepii` |
| Prod example: no published DB ports | `docker-compose.prod.example.yml` |
| Public DB on internet | N/A locally; must verify in OCI NSGs |

## IaC next steps

1. Commit OpenTofu/Terraform for VCN, NSG, Autonomous/DB or PG, Redis, Object Storage, LB  
2. Import existing OCI resources rather than recreate  
3. Store state securely; never put secrets in `.tf` files  
