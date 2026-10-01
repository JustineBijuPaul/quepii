# Quepii — CI/CD & Supply Chain (Module 33)

**Updated:** 2026-10-01

## Workflows

| Workflow | Purpose | Permissions |
| -------- | ------- | ----------- |
| `.github/workflows/ci.yml` | PR/main gates | `contents: read` |
| `.github/workflows/android-release.yml` | APK release | `contents: write`, `packages: write` |

## PR gates (`ci.yml`)

1. **gitleaks** secret scan  
2. **pnpm install --frozen-lockfile**  
3. **pnpm audit --audit-level=high** (advisory `continue-on-error` until remaining transitive CVEs triaged — logged, not silently ignored)  
4. Build workspace packages  
5. Typecheck API + worker  
6. Unit tests (crypto, shared, config, api, worker)  
7. Migrate + start API  
8. Integration + security tests  
9. Docker build API image + assert non-root user / no `.env` in image  

## Dependency policy

- Lockfile: `pnpm-lock.yaml` committed; CI uses `--frozen-lockfile`
- Dependabot: `.github/dependabot.yml` (npm weekly, actions weekly, docker monthly)
- Pin container tags (avoid `latest` in production compose example)
- Fastify bumped to **5.12.2** (header validation CVEs)

## Known audit findings (2026-10-01)

`pnpm audit --audit-level=high` reported multiple high/critical advisories in the monorepo graph (including previously vulnerable `fastify <5.12.2`). After bump, re-run audit in CI and triage remaining transitive issues. Do not mark supply chain PERFECT until critical/high production path CVEs are resolved or explicitly accepted.

## Container security

- Multi-stage `infrastructure/docker/api.Dockerfile`
- Non-root `USER quepii`
- `.dockerignore` excludes `.env`, tests, web/mobile, backups
- Worker Dockerfile: `infrastructure/docker/worker.Dockerfile`
- Image vulnerability scanner (Trivy/Grype) — **not yet in CI** (P2 remaining)

## Action pinning

Actions currently use major version tags (`@v4`). Prefer SHA pinning for high-security hardening (remaining work).

## Branch protection

Documented requirement for `main`: require PR reviews + passing CI. Enforcement is a GitHub org setting — **UNKNOWN** whether enabled on remote (not verifiable from local repo alone).

## android-release note

OCI APK publish step uses `continue-on-error: true` because OCI host may be unavailable; GitHub Release still proceeds. Documented exception — not a silent test bypass.

## Staging / production

- No automated production deploy from CI yet (intentional)
- Local/prod compose separation: `docker-compose.yml` vs `docker-compose.prod.example.yml`
- Rollback: redeploy previous image digest + restore DB from backup if migration incompatible
