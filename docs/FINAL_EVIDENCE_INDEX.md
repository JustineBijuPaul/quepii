# Final Evidence Index

**Date:** 2026-10-02  
**Commit:** `f7fc2b1437d2655bdd40cae6c05c9d5f4dc19e18`  

| Claim | Evidence type | Evidence location | Commit | Environment | Date | Result | Verification status |
| ----- | ------------- | ----------------- | ------ | ----------- | ---- | ------ | ------------------- |
| E2EE server boundary validated | automated security tests | `pnpm test:security` (71/71) | f7fc2b1+ | local | 2026-10-02 | PASS | VERIFIED (local) |
| Couple isolation | regression + security | `tests/regression/modules-98-100.test.ts` | uncommitted | local | 2026-10-02 | PASS | VERIFIED (local) |
| Push outbox no raw token | code + security | `notifications/service.ts`; module18 tests | uncommitted | local | 2026-10-02 | PASS | VERIFIED (local) |
| Web production build | Next build | `pnpm --filter @quepii/web build` | f7fc2b1+ | local | 2026-10-02 | PASS | VERIFIED (local) |
| Web bundle has no backend secrets | scan | `.ci-artifacts/web-production-acceptance.json` | f7fc2b1+ | local | 2026-10-02 | PASS | VERIFIED (local) |
| CSP/HSTS declared | config | `apps/web/next.config.ts` | f7fc2b1 | code | 2026-10-02 | present | CODE IMPLEMENTED |
| Deployed HTTPS headers | live probe | — | — | production | — | — | NOT VERIFIED |
| Crypto shared-lib interop | unit | `packages/crypto/src/interop/*` | uncommitted | local | 2026-10-02 | 14/14 | VERIFIED (local) |
| API e2e journeys | e2e | `pnpm test:e2e` 9/9 | f7fc2b1+ | local | 2026-10-02 | PASS | VERIFIED (local) |
| Contracts | contract | `pnpm test:contract` 6/6 | f7fc2b1 | local | 2026-10-02 | PASS | VERIFIED (local) |
| A11y automated selftest | script | `pnpm a11y:selftest` | f7fc2b1 | local | 2026-10-02 | PASS | VERIFIED (local) |
| Double Ratchet complete | — | Module 70 | — | — | — | BLOCKED | NOT VERIFIED / BLOCKED |
| OCI resources created | cloud | — | — | OCI | — | — | NOT VERIFIED |
| Terraform modules present | IaC | `infrastructure/terraform/` | f7fc2b1+ | repo | 2026-10-02 | present | CODE IMPLEMENTED |
| Vault production | cloud | — | — | OCI | — | — | NOT VERIFIED |
| FCM/APNs delivery | provider | — | — | staging/prod | — | — | NOT VERIFIED |
| WebRTC media | client | — | — | multi-client | — | — | NOT VERIFIED |
| Android/iOS device acceptance | device | Module 97 | — | device | — | — | NOT VERIFIED |
| Browser compatibility | browser | Module 98 matrix | — | — | — | — | NOT VERIFIED |
| Branch protection enforced | GitHub | org settings | — | GitHub | — | — | NOT VERIFIED |
| Local backup restore (historical) | script | `backup:restore-verify` | prior | local | prior | RESTORE_OK | LOCAL TESTED (re-run N/V this pass) |
