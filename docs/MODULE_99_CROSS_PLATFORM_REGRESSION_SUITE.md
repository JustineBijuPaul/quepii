# Module 99 — Cross-Platform Regression Suite

**Date:** 2026-10-02  
**Overall status:** PARTIAL  

## Golden fixtures (synthetic)

| Identity | Purpose |
| -------- | ------- |
| User A / B / C | Couple A↔B; C isolation |
| Device per login | Generated prekeys at login |
| Revoked device / expired session | Security + e2e revoke/refresh tests |
| Sentinels | `QUEPII_*_PRIVATE_SENTINEL_*` — never expected in server stores |

No real user data.

## What exists

| Suite | Command | Result (2026-10-02) |
| ----- | ------- | ------------------- |
| API security regression | `pnpm test:security` | **71/71 PASS** |
| API e2e journeys | `pnpm test:e2e` | **9/9 PASS** |
| API contracts | `pnpm test:contract` | **6/6 PASS** |
| Final isolation regression | `pnpm test:regression` | **2/2 PASS** |
| Shared crypto interop | `pnpm --filter @quepii/crypto test` | **14/14 PASS** |
| Web unit | `pnpm --filter @quepii/web test` | **29/29 PASS** |
| A11y selftest | `pnpm a11y:selftest` | PASS |

CI wired: `.github/workflows/ci.yml` runs security, e2e, contract, regression, crypto tests.

## Cross-platform matrix status

Device↔device UI paths require physical/simulator farms.

| Path | Crypto (shared lib) | Messaging API | UI / push / call media |
| ---- | ------------------- | ------------- | ---------------------- |
| Web → Web | IMPLEMENTED | IMPLEMENTED | PARTIAL / NOT VERIFIED |
| Web → Android | IMPLEMENTED (lib) | IMPLEMENTED (API) | NOT VERIFIED |
| Web → iOS | IMPLEMENTED (lib) | IMPLEMENTED (API) | NOT VERIFIED |
| Android → iOS | IMPLEMENTED (lib) | IMPLEMENTED (API) | NOT VERIFIED |
| Android → Android | IMPLEMENTED (lib) | IMPLEMENTED (API) | NOT VERIFIED |
| iOS → iOS | IMPLEMENTED (lib) | IMPLEMENTED (API) | NOT VERIFIED |

## Cryptographic compatibility

Web and mobile both depend on `@quepii/crypto`. Interop tests cover seal/open, media encrypt/decrypt, identity key encoding.

**DOUBLE RATCHET:** BLOCKED (Module 70 Gate 1) — do not claim Signal-equivalent FS/PCS.

## Deferred (no fake tests)

| Feature | Status |
| ------- | ------ |
| Store compliance automation | DEFERRED |
| Visual snapshot farm | DEFERRED (no established visual infra beyond docs) |
| Live FCM/APNs delivery | NOT VERIFIED |
| WebRTC media exchange | NOT VERIFIED |

## Artifacts policy

See `docs/REGRESSION_TEST_POLICY.md` — no plaintext private messages, keys, or tokens in CI artifacts.
