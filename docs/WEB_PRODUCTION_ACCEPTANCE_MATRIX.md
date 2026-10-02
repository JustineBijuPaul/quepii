# Web Production Acceptance Matrix (Module 98)

**Environment:** local (API localhost:3001)  
**Commit base:** `f7fc2b1`  
**Date:** 2026-10-02  

| Check | Status | Evidence | Notes |
| ----- | ------ | -------- | ----- |
| Production build | IMPLEMENTED | `pnpm --filter @quepii/web build` | standalone output |
| Typecheck | IMPLEMENTED | web typecheck | |
| Unit tests | IMPLEMENTED | 29/29 | |
| Bundle secrets | IMPLEMENTED | rg on `.next` | clean |
| CSP configured | IMPLEMENTED | next.config.ts | |
| HSTS (prod build) | IMPLEMENTED | next.config.ts | |
| Deployed HTTPS headers | NOT VERIFIED | — | no public origin |
| Registration (API) | IMPLEMENTED | e2e/security | browser form NOT VERIFIED |
| Login / logout (API) | IMPLEMENTED | e2e | |
| Session refresh / revoke | IMPLEMENTED | security | |
| Route guards | PARTIAL | middleware + API | browser matrix NOT VERIFIED |
| Couple isolation | IMPLEMENTED | regression 100 | |
| E2EE send/receive path | IMPLEMENTED | security sentinels | |
| Offline outbox flush | PARTIAL | unit helpers | browser close/reopen NOT VERIFIED |
| Media ciphertext | IMPLEMENTED | security media | browser UX NOT VERIFIED |
| Voice notes | PARTIAL | mime validation | cross-browser NOT VERIFIED |
| Realtime WS | PARTIAL | security WS | multi-tab NOT VERIFIED |
| Web push | PARTIAL | outbox privacy | permission UX NOT VERIFIED |
| WebRTC media | NOT VERIFIED | signaling only | |
| Accessibility automated | PARTIAL | a11y:selftest | |
| Performance CWV | NOT VERIFIED | — | |
| Deploy / rollback | NOT VERIFIED | — | |
