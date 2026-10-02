# Quepii — CI Security Policy (Module 84)

## SECURITY_GATE

Aggregate control run by `node scripts/ci/security-gate.mjs` and `.github/workflows/ci.yml` job `SECURITY_GATE`.

| Control | Behavior |
| ------- | -------- |
| Secret scan (gitleaks) | Fail closed |
| SAST (`scripts/ci/sast-scan.sh`) | Fail closed |
| IaC scan (`scripts/ci/iac-scan.sh`) | Fail closed |
| Lockfile frozen install | Fail closed |
| Dependency audit (high+) | Fail unless time-bound exception in `ci/security-exceptions.json` |
| Container CRITICAL (Trivy) | Fail closed in `build-test` |
| SBOM generation | Required artifact; must not contain secrets |
| Unit / integration / security / e2e | Fail closed in `build-test` |

## Severity policy

| Severity | Action |
| -------- | ------ |
| CRITICAL runtime | Fail CI |
| HIGH runtime-exploitable | Fail CI |
| HIGH transitive / tooling | Exception with owner + expiry |
| MODERATE | Report via Dependabot |
| LOW | Report |

## Exceptions

File: `ci/security-exceptions.json`

Required fields: package, version, vulnerability, reason, impact, mitigation, owner, expiry, approval.

Expired exceptions → gate **FAIL**. No permanent silent `continue-on-error` on critical controls.

## Forbidden in CI logs / artifacts

Passwords, tokens, private keys, Vault values, message plaintext, production credentials.
