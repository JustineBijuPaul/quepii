# Quepii — CI/CD & Supply Chain (Module 33)

**Updated:** 2026-10-01

## Workflows

| Workflow | Purpose | Permissions |
| -------- | ------- | ----------- |
| `.github/workflows/ci.yml` | PR/main gates | `contents: read` |
| `.github/workflows/android-release.yml` | APK release | `contents: write`, `packages: write` |

## PR gates (`ci.yml`) — Modules 84–86

### Job `SECURITY_GATE`

1. **gitleaks** secret scan (fail closed)  
2. **pnpm install --frozen-lockfile**  
3. **SAST** `scripts/ci/sast-scan.sh`  
4. **IaC scan** `scripts/ci/iac-scan.sh`  
5. **SECURITY_GATE** aggregator (`scripts/ci/security-gate.mjs`) — dependency audit fail unless time-bound exception in `ci/security-exceptions.json`  
6. **SBOM** `.ci-artifacts/sbom.cdx.json`  

### Job `build-test` (needs SECURITY_GATE)

7. Build packages + typecheck + unit tests  
8. Observability alert self-test  
9. Migrate + start API  
10. Integration + security + **E2E** tests  
11. Docker build SHA-tagged image + non-root / no `.env`  
12. **Trivy** CRITICAL fail-closed  
13. Terraform validate (Docker)  

See `docs/CI_SECURITY_POLICY.md`.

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
