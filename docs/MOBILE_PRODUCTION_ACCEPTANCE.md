# Mobile Production Acceptance Checklist (Module 97)

**Build:** local workspace  
**Version:** 0.1.0 (`apps/mobile/package.json`)  
**Commit:** see MODULES_93_97 report  
**Environment:** API at developer/staging — **not** production OCI acceptance

## Android

| Item | Device | OS | Result |
| ---- | ------ | -- | ------ |
| Install / launch | — | — | NOT VERIFIED |
| Register → chat | — | — | NOT VERIFIED (API journeys pass) |
| Media / voice | — | — | NOT VERIFIED |
| Push | — | — | NOT VERIFIED |
| Calling | — | — | NOT VERIFIED |
| Background / resume | — | — | NOT VERIFIED |
| Rotation | — | — | NOT VERIFIED |
| Biometrics | — | — | NOT VERIFIED |

## iOS

| Item | Result |
| ---- | ------ |
| All device acceptance | NOT VERIFIED (no Apple CI / device farm in this environment) |

## Automated / code evidence

| Area | Result |
| ---- | ------ |
| Authentication (API) | PASS (`test:e2e`) |
| Connection (API) | PASS |
| Messaging / idempotency | PASS |
| Offline outbox unit | PASS (existing unit tests) |
| Media upload-session | PASS (API) |
| Device revoke (API) | PASS |
| Typecheck mobile | PASS |
| Secrets in APK | NOT VERIFIED (no release APK scan this session) |
| Production API URL baked | OPERATOR CHECK — verify `apps/mobile/src/lib/config.ts` before store |

## Network / lifecycle / permissions

All physical-device rows: **NOT VERIFIED**.

## Security acceptance (API-backed)

| Check | Result |
| ---- | ------ |
| Expired/revoked session | PASS (API e2e revoke/logout) |
| No plaintext in API responses | PASS (sentinel checks) |
| Invalid invite | PASS |

## Performance

Compare Module 88 budgets — device FPS/memory **NOT VERIFIED**.

## Known issues

- Call UI without in-call video surface on mobile  
- Push provider live delivery open  
- Store metadata / privacy nutrition labels: operator responsibility  

## Release recommendation

**NOT APPROVED for production store release** until Android physical acceptance + iOS verification + push + production config audit are complete.

Recommendation: **staging candidate only** based on API journey + unit evidence.
