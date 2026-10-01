# Security Implementation Matrix

Maps mandatory security requirements to implementation and tests.

| Requirement | Source | Implementation | File/module | Test | Status |
|-------------|--------|----------------|-------------|------|--------|
| TLS everywhere (prod) | SECURITY_MODEL / API_SPEC | Ingress/TLS ops; local HTTP for DX | infra / deploy | manual | PARTIAL |
| No plaintext private messages on server | CRYPTOGRAPHY_SPEC / API_SPEC | Message service stores BYTEA ciphertext only | `apps/api/src/modules/messages/service.ts` | integration | IMPLEMENTED |
| No private keys to backend | CRYPTOGRAPHY_SPEC | Device/crypto APIs accept public material only | `devices/routes.ts`, `crypto/routes.ts` | validation | IMPLEMENTED |
| Fail closed on authz failure | SECURITY_MODEL | `requireAuth` + object checks | `middleware/auth.ts` | security tests | IMPLEMENTED |
| Access tokens short-lived + device/session bound | API_SPEC / DEVICE_MODEL | JWT claims `sub/device_id/session_id` | `auth/tokens.ts` | integration | IMPLEMENTED |
| Refresh token hashed + rotation + reuse detection | SECURITY_MODEL | SHA-256 hash; rotate; revoke on reuse | `auth/service.ts` | security | IMPLEMENTED |
| Passwords Argon2id, never plaintext | SECURITY_MODEL | argon2 | `auth/service.ts` | integration | IMPLEMENTED |
| Account enumeration resistance | SECURITY_MODEL | Uniform login failure; careful register conflict | `auth/service.ts` | security | PARTIAL |
| One-partner invariant | PRODUCT / DATABASE | FOR UPDATE + unique partial index | `connections/service.ts`, migration | concurrency test | IMPLEMENTED |
| Invite tokens random, hashed, single-use, TTL | API_SPEC | 32-byte token, hash storage | `connections/service.ts` | security | IMPLEMENTED |
| Device revocation closes sessions/push | DEVICE_MODEL | Transactional revoke | `devices/routes.ts` | security | IMPLEMENTED |
| WebSocket authenticated | API_SPEC INV-API-008 | Token verify + session/device check | `ws/routes.ts` | manual | IMPLEMENTED |
| IDOR on messages | THREAT_MODEL | Conversation membership checks | `messages/service.ts` | integration | IMPLEMENTED |
| Idempotent message send | API_SPEC | Idempotency-Key table | `messages/service.ts` | integration | IMPLEMENTED |
| Rate limiting | API_SPEC | Global Fastify rate-limit | `main.ts` | — | PARTIAL |
| Security event audit (no content) | SECURITY_MODEL | `security_events` metadata only | `security/events.ts` | — | IMPLEMENTED |
| Config fail-closed in production | SECURITY_MODEL | `@quepii/config` | `packages/config` | unit via boot | IMPLEMENTED |
| CSP / security headers (web) | SECURITY_MODEL | next.config headers | `apps/web/next.config.ts` | — | IMPLEMENTED |
| CORS allowlist | SECURITY_MODEL | env CORS_ORIGINS | `main.ts` | — | IMPLEMENTED |
| No plaintext encryption fallback | CRYPTOGRAPHY_SPEC | Documented + client fails closed | `packages/crypto`, web chat | unit | IMPLEMENTED (policy) |
| Signal Protocol production | CRYPTOGRAPHY_SPEC | Abstraction + interim seal only | `packages/crypto` | unit | BLOCKED (OD-001) |
| Media encryption before upload | CRYPTOGRAPHY_SPEC | `encryptMedia` helper; API pending | `packages/crypto/media` | unit | PARTIAL |
| Push payload privacy | PRIVACY_MODEL | Not implemented | — | — | NOT_STARTED |
| Secure web token storage | DEVICE_MODEL | sessionStorage interim | `apps/web/src/lib/session.ts` | — | GAP |
| SQL parameterized | DATABASE_SPEC | `pg` parameterized queries | all services | — | IMPLEMENTED |
| Account deletion revokes first | PRIVACY_MODEL | DELETE /me + worker | users + worker | — | IMPLEMENTED |

Statuses: IMPLEMENTED · PARTIAL · GAP · BLOCKED · NOT_STARTED
