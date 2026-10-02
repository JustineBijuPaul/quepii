# Quepii — E2E Testing Guide (Module 86)

## Suites

| Suite | Location | CI |
| ----- | -------- | -- |
| API journeys | `apps/api/tests/e2e/user-journeys.test.ts` | Yes (`test:e2e`) |
| Web Playwright smoke | `e2e/web/` | Optional / local |
| Mobile Maestro | `e2e/maestro/` | NOT VERIFIED (no device farm) |

## Commands

```bash
# API must be running with test DB
pnpm test:e2e

# Optional browser
# see e2e/web/README.md
```

## Coverage (API E2E)

- Health live / ready / deep / metrics (no sentinel leak)  
- Auth register / wrong password / login  
- Couple invite / redeem / second-partner deny  
- Encrypted message send + sync (ciphertext only)  
- Device revoke → authenticated actions denied  

## Not fully automated yet

- Offline queue flush UI  
- Voice note record/play  
- Full WebRTC media  
- Push provider delivery  
- App lock biometrics  
- Deep link edge cases on device  

Mark those **NOT VERIFIED** / **PARTIAL** until device/browser farms exist.

## Artifact security

- Playwright: screenshots/traces/video **off** by default  
- Never commit chat content captures  
- Synthetic emails only (`e2e_*@example.com`)
