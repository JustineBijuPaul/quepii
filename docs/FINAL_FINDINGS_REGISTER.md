# Final Findings Register

**Updated:** 2026-10-02  
**Statuses:** Open | In progress | Resolved | Risk accepted | Deferred | Not verified  

| ID | Module | Severity | Description | Impact | Evidence | Reproduction | Status | Owner | Required action |
| -- | ------ | -------- | ----------- | ------ | -------- | ------------ | ------ | ----- | --------------- |
| F-070 | 70 | P0 | Full Double Ratchet / FS / PCS incomplete | Protocol security below Signal-class claims | crypto registry tests; CRYPTOGRAPHY_SPEC | N/A — Gate 1 | Open / Risk accepted (must not claim) | crypto | Complete Gate 1 or keep BLOCKED in all marketing |
| F-018 | 18 | P1 | Live FCM/APNs/Web Push delivery unverified | Users may miss notifications | outbox + adapters only | Needs provider creds | Not verified | infra | Staging delivery drill |
| F-067 | 67 | P1 | WebRTC media exchange unverified | Calling may be signaling-only | security signaling/TURN | Needs two clients + TURN | Not verified | realtime | Media smoke matrix |
| F-034 | 34–82 | P1 | OCI live resources / Vault / managed backup NOT VERIFIED | Cannot assert prod infra | TF modules present; no apply evidence | OCI console / apply | Not verified | infra | Apply + evidence pack |
| F-097 | 97 | P1 | Mobile device production acceptance NOT VERIFIED | Store/release risk | Module 97 checklist | Physical devices | Not verified | mobile | Device matrix |
| F-098 | 98 | P1 | Browser compatibility + deployed HTTPS headers NOT VERIFIED | Web release risk | acceptance script | Browser farm + origin | Not verified | web | Matrix + header probe |
| F-085 | 85 | P1 | GitHub branch protection enforcement NOT VERIFIED | Release control gap | CODEOWNERS/release.yml only | Org settings | Not verified | platform | Enforce required checks |
| F-PUSH-TOKEN | 18/66 | P0→Resolved | Raw push tokens in Redis outbox | Token theft if Redis exposed | security module18 | Send with sentinel-in-token | **Resolved** 2026-10-02 | platform | Worker resolves via token_id |
| F-WEB-BEARER | 21/60 | P2 | Access tokens in web client storage | XSS impact higher | architecture | Inspect storage | Open / historically risk-accepted | web | HttpOnly cookie migration |
| F-ADMIN-MFA | 36 | P2 | Admin MFA incomplete | Admin account takeover risk | admin module | Flag present | Open | admin | Enforce WebAuthn/TOTP |
| F-A11Y | 96 | P2 | Screen-reader manual NOT VERIFIED | A11y gaps | a11y selftest only | VoiceOver/TalkBack | Not verified | a11y | Manual pass |
| F-PERF | 89 | P3 | CWV / Lighthouse NOT VERIFIED | Perf unknown in prod | budgets script | Lighthouse | Not verified | web | Measure |
| F-VISUAL | 99 | P3 | Visual regression deferred | UI regressions | no infra | — | Deferred | qa | Add when infra exists |

## Severity guide

- **P0** — Production/security blocker unless formally risk-accepted  
- **P1** — Major production risk  
- **P2** — Significant defect/improvement  
- **P3** — Minor/non-blocking  
