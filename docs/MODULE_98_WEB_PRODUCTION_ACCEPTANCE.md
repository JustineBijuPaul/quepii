# Module 98 — Web Production Acceptance

**Date:** 2026-10-02  
**Commit:** `f7fc2b1437d2655bdd40cae6c05c9d5f4dc19e18` (+ uncommitted acceptance hardening)  
**Overall status:** PARTIAL  

## Architecture inventory

| Item | Evidence |
| ---- | -------- |
| Entry | `apps/web` Next.js 15 App Router |
| Build | `next build`, `output: "standalone"` |
| API URL | `NEXT_PUBLIC_API_URL` (fallback `http://localhost:3001` — client-safe) |
| WebSocket | Derived from API origin (`ws`/`wss`) in chat page |
| CSP / HSTS / Permissions-Policy | `apps/web/next.config.ts` (HSTS only when `NODE_ENV=production`) |
| Auth | Bearer session in client; backend authoritative |
| Service worker / PWA | NOT IMPLEMENTED |
| Analytics | NOT IMPLEMENTED |
| Docker / reverse proxy | `infrastructure/docker` + deploy scripts; **OCI HTTPS NOT VERIFIED** |

## Acceptance results

| Area | Status | Evidence |
| ---- | ------ | -------- |
| Production build | IMPLEMENTED | `pnpm --filter @quepii/web build` PASS; routes generated |
| Typecheck / unit tests | IMPLEMENTED | typecheck PASS; 29/29 web unit |
| Bundle secret scan | IMPLEMENTED | no private keys / JWT / DATABASE_URL in `.next` |
| Config smell scan | IMPLEMENTED | localhost fallbacks only; no hardcoded secrets |
| Auth / session (API-backed) | PARTIAL | e2e + security cover register/login/refresh/revoke; browser UX NOT VERIFIED |
| Route protection | PARTIAL | middleware + backend 401; browser deep-link matrix NOT VERIFIED |
| Couple isolation | IMPLEMENTED (API) | regression + security IDOR tests PASS |
| E2EE boundary | IMPLEMENTED (API) | sentinel tests 71/71; web encrypt path via `@quepii/crypto` |
| Messaging / offline / sync | PARTIAL | unit outbox/sync helpers; browser offline close/reopen NOT VERIFIED |
| Media / voice | PARTIAL | API media E2EE + web media validation tests; browser upload UX NOT VERIFIED |
| Realtime | PARTIAL | WS security tests PASS; multi-tab browser NOT VERIFIED |
| Web push | PARTIAL | registration API + privacy-safe outbox; browser permission flow NOT VERIFIED |
| WebRTC media | NOT VERIFIED | signaling/TURN credential tests only; no media exchange evidence |
| Security headers (deployed HTTPS) | NOT VERIFIED | declared in next.config; live origin not probed |
| Accessibility | PARTIAL | `pnpm a11y:selftest` PASS; screen readers NOT VERIFIED |
| Performance / LCP | NOT VERIFIED | budgets script exists; CWV not measured this pass |
| Deployment / rollback | NOT VERIFIED | no staging/OCI deploy executed |

## Hardening in this module

- Forgot-password UI hides `debug_token` in production builds (`apps/web/src/app/auth/forgot/page.tsx`).
- API already gates `debug_token` behind `!env.isProductionLike`.
- Acceptance gate script: `scripts/acceptance/web-production-acceptance.mjs` → `pnpm acceptance:web`.

## Gate script result

```text
WEB_PRODUCTION_ACCEPTANCE PASS_WITH_NOT_VERIFIED
Artifact: .ci-artifacts/web-production-acceptance.json
```

## Matrices

- `docs/WEB_PRODUCTION_ACCEPTANCE_MATRIX.md`
- `docs/WEB_BROWSER_COMPATIBILITY_MATRIX.md`
- `docs/WEB_SECURITY_ACCEPTANCE.md`
- `docs/PRODUCTION_RELEASE_CHECKLIST.md`
