# Quepii — Release Process (Module 85)

## Branch model

- `dev` — integration  
- `main` / `master` — production-intended  

## Required flow

```text
PR → CI (SECURITY_GATE + build-test) → review (CODEOWNERS) → merge
  → Release workflow (workflow_dispatch) → staging deploy (manual)
  → acceptance → production deploy (manual, confirm_production)
```

Production is **not** auto-deployed from CI.

## Branch protection (GitHub settings — enforce in org)

Require for `main` / `dev`:

- Pull request before merge  
- Required checks: `SECURITY_GATE`, `build-test`  
- Dismiss stale approvals  
- No force push / no deletion  
- CODEOWNERS review for critical paths  

**Enforcement status:** NOT VERIFIED from local clone alone (org setting).

## Versioning

| Identifier | Source |
| ---------- | ------ |
| App version | `package.json` `0.1.0` |
| Image tag | `quepii-api:<git-sha>` (never `latest` alone) |
| Release evidence | `.ci-artifacts/release-evidence.json` |

## Migrations

1. Backup (`pnpm backup:pg`) before production migrate  
2. Run migrations with migrate identity  
3. App rollback ≠ DB rollback — document irreversible migrations  

## Approvals

- Staging: engineering  
- Production: engineering lead + confirm string `deploy-production` on Release workflow  

## Rollback

1. Redeploy previous image digest  
2. Restore DB only if migration incompatible (DR runbook)  
3. Rotate secrets if release leaked credentials  

## Evidence pack

commit SHA · version · image tag · security-gate.json · SBOM · test results · migration notes · approver · rollback pointer
