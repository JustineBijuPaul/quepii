# Quepii — Implementation Status

**Updated:** 2026-10-01  
**Repository state at audit:** docs-only (no application code) → monorepo foundation implemented.

## Current architecture

```text
quepii/
├── apps/api          Fastify + PostgreSQL + Redis + WebSocket
├── apps/web          Next.js client (auth, connect, chat, devices, settings)
├── apps/mobile       React Native / Expo scaffold + secure-storage contracts
├── apps/worker       Retention / deletion / snap expiry jobs
├── packages/*        types, validation, config, crypto, protocol, api-client, shared, ui
├── database/migrations
├── infrastructure/
├── tests/ (+ apps/api/tests)
└── docs/             product + security normative specs
```

**Stack:** pnpm + Turborepo, Node 22 TypeScript, PostgreSQL 16, Redis 7, S3-compatible (MinIO), WebRTC TURN optional.

## Existing components

| Area | Status | Notes |
|------|--------|-------|
| Spec documents (9) | PRODUCTION_READY | Source of truth |
| Monorepo / tooling | IMPLEMENTED | pnpm, turbo, strict TS |
| Docker compose (PG/Redis/MinIO) | IMPLEMENTED | Local DX |
| DB schema migration 001 | IMPLEMENTED | Per DATABASE_SPEC + one-partner index |
| Config validation | IMPLEMENTED | Fail-closed `@quepii/config` |
| Auth (register/login/refresh/logout) | IMPLEMENTED | Argon2id, JWT access, hashed refresh rotation |
| Devices | IMPLEMENTED | Register, list, revoke, verify |
| Partner connection + invites | IMPLEMENTED | Transactional redeem + unique active membership |
| Crypto public key APIs | IMPLEMENTED | Prekey upload/fetch/rotate; OTP atomic consume |
| Encrypted messaging API | IMPLEMENTED | Ciphertext envelopes, idempotency, sync, delivery |
| WebSocket realtime | IMPLEMENTED | Auth’d `/v1/ws`, typing fan-out |
| Privacy settings API | IMPLEMENTED | Safer defaults |
| Account deletion kickoff | IMPLEMENTED | Immediate revoke + deletion_jobs |
| Crypto package (identity/media/seal) | IMPLEMENTED | Noble; libsignal adapter pending Gate 1 |
| Web client MVP | IMPLEMENTED | Auth → connect → chat ciphertext path |
| Worker jobs | IMPLEMENTED | Snap expiry + deletion progression |
| Unit/integration/security tests | IN_PROGRESS | Crypto unit + API integration/security |
| Mobile native app | IN_PROGRESS | Expo app + signed release APK; OCI always-latest + GH Releases CI |
| Media upload/download | NOT_STARTED | Schema ready |
| Calls / WebRTC signaling | NOT_STARTED | Schema ready |
| Snaps / stickers product APIs | NOT_STARTED | Schema ready |
| Push (FCM/APNs/Web Push) | NOT_STARTED | |
| Offline sync polish | NOT_STARTED | API sync cursor exists |
| Full libsignal Double Ratchet | BLOCKED | Open decision / Gate 1 library validation |
| Production OCI/K8s | NOT_STARTED | Dockerfiles started |

## Missing components

- Full Signal Protocol (libsignal) session encrypt/decrypt on all clients
- Encrypted media upload sessions + object-storage authorization
- Voice notes, snaps, stickers, social-link feature APIs
- Audio/video call signaling + TURN credential vending
- Push notification pipeline with privacy-safe payloads
- Biometric app lock / privacy shield native modules
- Blocking/reporting APIs
- Admin/support tooling (no plaintext viewer)
- Load tests, mobile E2E, web E2E automation
- Terraform/K8s production manifests
- Secret scanning / container scanning gates beyond CI skeleton

## Security gaps

1. **Messaging crypto:** Interim AES-GCM seal helper for pipeline tests — **not** production Double Ratchet. Must complete CRYPTOGRAPHY_SPEC Gate 1–2 before claiming E2EE production readiness.
2. **Web token storage:** Access/refresh in `sessionStorage` is interim; migrate to HttpOnly cookie / WebAuthn-wrapped storage.
3. **WebSocket token in query string:** Supported for browser WS bootstrap; prefer subprotocol / first-message auth to avoid Referer leakage.
4. **Signed prekey signatures:** Scaffold signing is not libsignal-compatible; clients must not treat it as verified Signal identity.
5. **Rate limits:** Global Fastify limit only; per-account/device/endpoint layers incomplete.
6. **Media:** No upload path yet — gap vs MEDIA security requirements.

## Privacy gaps

1. Notification privacy pipeline not implemented (no FCM/APNs yet).
2. Link preview privacy controls not implemented.
3. Analytics intentionally absent (good) — document any future vendor under PRIVACY_MODEL.
4. Backup encryption/restore runbooks not yet operationalized.

## Specification gaps / conflicts

See `docs/OPEN_DECISIONS.md` (updated from full-spec extraction passes).

Notable resolutions applied:

- One-partner invariant: `users.active_connection_id` + `connection_members(is_active)` unique partial index + `SELECT FOR UPDATE` (DATABASE_SPEC §39).
- Auth: email+password for v1 (API_SPEC allows multiple methods); passkeys deferred; verify-first gate deferred (OD-007).
- Classification: `DATA_CLASSIFICATION.md` canonical over PRIVACY/SECURITY naming drift (OD-006).
- Push copy: generic by default (OD-010).
- Connection states: connected/disconnected + invitation lifecycle; blocks separate (OD-009).
- Delivery path alias `/ack` vs `/delivery` still pending (OD-008).

## Implementation phases

| Phase | Name | Status |
|------:|------|--------|
| 0 | Spec & repo audit | DONE |
| 1 | Monorepo foundation | DONE |
| 2 | Infrastructure (local) | DONE |
| 3 | Database | DONE |
| 4 | Backend foundation | DONE |
| 5 | Authentication | DONE |
| 6 | Device identity | DONE |
| 7 | Partner connection | DONE |
| 8 | Cryptographic foundation | IN_PROGRESS (abstraction + interim seal; libsignal pending) |
| 9 | Messaging (ciphertext) | DONE (server) / IN_PROGRESS (client ratchet) |
| 10–28 | Media → Production audit | NOT_STARTED / partial |

## Feature matrix

| Feature | Status | Backend | Web | Mobile | Database | Security | Tests | Docs |
|---------|--------|---------|-----|--------|----------|----------|-------|------|
| Auth | IMPLEMENTED | ✓ | ✓ | scaffold | ✓ | ✓ | ✓ | ✓ |
| Devices | IMPLEMENTED | ✓ | ✓ | scaffold | ✓ | ✓ | partial | ✓ |
| Partner connection | IMPLEMENTED | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ |
| E2EE messaging | IN_PROGRESS | ciphertext ✓ | interim | — | ✓ | gap: ratchet | partial | ✓ |
| Media | NOT_STARTED | — | — | — | ✓ | — | — | ✓ |
| Calls | NOT_STARTED | — | — | — | ✓ | — | — | ✓ |
| Push | NOT_STARTED | — | — | — | ✓ | — | — | ✓ |
| App lock | NOT_STARTED | prefs ✓ | — | contract | ✓ | — | — | ✓ |
| Deletion | IN_PROGRESS | kickoff ✓ | — | — | ✓ | ✓ | — | ✓ |

## Open decisions

Tracked in `docs/OPEN_DECISIONS.md`.
