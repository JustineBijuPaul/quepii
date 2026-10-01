# Quepii — Production Readiness Report

**Date:** 2026-10-01  
**Verdict:** **Not production-ready.** Foundation through encrypted message routing is in place; cryptographic protocol Gate 1, media/calls/push, and hardening remain open.

> Quepii is a privacy-first, end-to-end encrypted, two-person communication platform with a minimal-trust backend and independently secured devices.

## Implemented features

- Monorepo (pnpm/turbo) with apps: API, web, worker, mobile scaffold
- PostgreSQL schema per DATABASE_SPEC (users, devices, sessions, connections, messages ciphertext, prekeys, media metadata, snaps, calls, privacy/security settings, blocks/reports, deletion jobs)
- One-partner invariant (transaction + unique active membership)
- Auth: register, login, refresh (rotation/reuse detection), logout, logout-all
- Devices: register, list, revoke, verify
- Partner invites: create/redeem/disconnect
- Crypto APIs: prekey upload, bundle fetch (atomic OTP), rotate
- Messaging: send ciphertext, sync cursor, delivery updates, idempotency
- WebSocket authenticated channel + typing
- Privacy settings API + web UI
- Web MVP: landing, auth, connect, chat (ciphertext), devices, settings
- Worker: snap expiry, account deletion cleanup
- Local docker-compose: Postgres, Redis, MinIO
- CI workflow skeleton
- Docs: IMPLEMENTATION_STATUS, SECURITY/THREAT matrices, OPEN_DECISIONS

## Remaining work

- libsignal / Signal Protocol production integration (OD-001)
- Encrypted media upload/download + MIME/signature validation
- Voice notes, snaps, stickers, social links product flows
- WebRTC signaling + short-lived TURN credentials
- Push (FCM/APNs/Web Push) with privacy-safe payloads
- Native mobile app (Expo/RN) with Keystore/Keychain, biometrics, call UI
- Blocking/reporting enforcement across messaging/calls/presence
- Layered rate limits, full security regression suite, load tests
- Production IaC (OCI/K8s), secrets manager, backups/restore drills
- HttpOnly cookie / WebAuthn web session storage

## Security controls

| Control | State |
|---------|-------|
| TLS (prod) | Required at deploy — not enforced in local DX |
| E2EE content path (server ciphertext) | Yes |
| Production Double Ratchet | No (blocked on library gate) |
| Device-bound sessions | Yes |
| Refresh hashing/rotation | Yes |
| Object-level authorization | Yes (core resources) |
| Invite security | Yes |
| Security audit events | Yes |
| Secure web secret storage | Gap |

## Privacy controls

| Control | State |
|---------|-------|
| No server plaintext content | Yes |
| Notification privacy | Not implemented |
| Logging privacy (no content) | Designed / structured logs without payloads |
| Retention / deletion jobs | Partial (worker) |
| Safer privacy defaults | Yes |

## Threat coverage

See `docs/THREAT_IMPLEMENTATION_MATRIX.md`. Core IDOR, invite, session, and one-partner threats covered by tests; media/call/push threats open.

## Test coverage

- Unit: `@quepii/crypto` media + seal tamper tests
- Integration: auth → invite → redeem → ciphertext send + IDOR
- Concurrency: dual redeem of same invite
- Security: logout refresh reject, unauthenticated /me, invite invalid
- Missing: load, mobile E2E, web E2E, full crypto ratchet suite

## Known limitations

- Messaging seal helper is **not** Signal Protocol
- Web stores tokens in sessionStorage
- Chat UI requires manual recipient device id (device directory incomplete)
- Media/calls/push not shipped
- Mobile is scaffold-only

## Known residual risks

- Metadata exposure to operators
- Endpoint compromise
- XSS impact on web token storage
- Incomplete abuse rate limiting
- Dependency/supply-chain risk pending continuous scanning

## Infrastructure requirements

- PostgreSQL 16+, Redis, S3-compatible private bucket
- WSS-capable API instances, workers
- STUN/TURN for calls
- Secrets manager, encrypted backups, monitoring/alerting
- TLS termination, network segmentation (DB/Redis private)

## Deployment instructions (local)

```bash
cp .env.development.example .env
docker compose up -d
pnpm install
pnpm db:migrate
pnpm --filter @quepii/api dev
pnpm --filter @quepii/web dev
```

## Production blockers

1. Complete CRYPTOGRAPHY_SPEC Gate 1–5 (libsignal)
2. Media + push + calls security paths
3. Production secrets, TLS, private networking
4. Web secure session storage
5. Security/load/E2E test gates green in CI
6. Backup restore proof + retention ops
7. Penetration test / external review

**Do not claim absolute security.**
