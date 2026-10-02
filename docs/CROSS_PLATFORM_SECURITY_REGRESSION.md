# Cross-Platform Security Regression

**Suite:** `pnpm --filter @quepii/api test:security`  
**Result (2026-10-02 local):** **71/71 PASS**  

(Historical baseline was 64/64; additional modules 68–75 coverage expanded the suite.)

## Categories covered

| Category | Status |
| -------- | ------ |
| Authentication / refresh reuse | PASS |
| Authorization / mass assignment | PASS |
| Couple isolation / one-partner | PASS |
| Device revoke | PASS |
| E2EE plaintext sentinels (API/DB/Redis/metrics/push payload) | PASS |
| Push outbox: no raw token; fingerprint only | PASS (fixed Module 98–100) |
| WebSocket auth / revoke | PASS |
| Media IDOR / ciphertext | PASS |
| Admin RBAC / step-up | PASS |
| TURN credential authz | PASS |
| Password reset anti-enumeration | PASS |
| Rate limit / oversized JSON / path traversal | PASS |

## Critical fix in this gate

Push Redis outbox previously stored raw provider tokens (and tests embedding sentinels in tokens failed).  
**Fix:** outbox stores `token_id` + `token_fp` only; worker resolves token from Postgres.

## Remaining security gaps (not regressions of the suite)

| Item | Status |
| ---- | ------ |
| Full Double Ratchet / FS / PCS | BLOCKED |
| Live OCI / Vault / TLS evidence | NOT VERIFIED |
| Endpoint compromise / screenshots | Out of server E2EE boundary |
| HttpOnly cookie session on web | DEFERRED |
