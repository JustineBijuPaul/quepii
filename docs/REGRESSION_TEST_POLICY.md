# Regression Test Policy

## Fail the pipeline on

- Security regression failures  
- Contract regression failures  
- E2EE sentinel / authorization failures  
- Critical API regression (`test:regression`)  
- Crypto package test failures  

Configured in `.github/workflows/ci.yml`.

## Quarantine rules

1. Identify root cause.  
2. Fix if possible.  
3. Otherwise quarantine explicitly with owner, reason, removal date.  
4. Quarantined ≠ passing.  
5. No permanent skips of flaky P0 security tests.

## Sensitive artifacts

Never commit or upload:

- plaintext private messages  
- private keys / session secrets  
- access or refresh tokens  
- passwords  
- provider / TURN / DB credentials  

Sanitize screenshots, traces, videos, logs. Prefer synthetic sentinels.

## Environments

| Label | Meaning |
| ----- | ------- |
| LOCAL | Developer/CI against local Postgres/Redis |
| STAGING | Deployed non-prod |
| OCI / PRODUCTION | Live cloud — require tangible evidence |

Never merge these categories in reports.
