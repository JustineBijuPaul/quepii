# Quepii — Implementation Status

**Updated:** 2026-10-09

**Current go-live verdict:** full production is **NOT READY**. A controlled beta is **READY WITH CONDITIONS**. The evidence is `docs/PRODUCTION_READINESS_MASTER_AUDIT.md` (`dev` @ `35930c0`). Older “READY WITH CONDITIONS” lines in this file and in the 2026-10-02 audits are historical.

Web sign-in now keeps a short-lived access token and an HttpOnly refresh cookie (30-day absolute lifetime, 14-day idle cutoff). Closing the browser does not end the device or its encryption keys. See `docs/WEB_LONG_SESSION_IMPLEMENTATION_REPORT.md`.

Voice notes encrypt on the device before upload (AES-256-GCM media key inside the session envelope). Stopping a recording queues that ciphertext on the existing message outbox and shows the note immediately. iOS, live cross-device playback, and crash recovery are not verified. See `docs/VOICE_NOTES_IMPLEMENTATION_REPORT.md`.

Photos are previewed locally, resized in the browser, stripped of JPEG EXIF, encrypted, and queued on that same outbox. A live photo between phone and web was not sent in this session. See `docs/PHOTO_MESSAGING_IMPLEMENTATION_REPORT.md`.

Videos preview locally, then the whole file is encrypted and queued on that outbox. There is no local transcode, trim, or resumable upload. See `docs/VIDEO_IMPLEMENTATION_REPORT.md`.

Snaps are view-once media on that same outbox. The server allows one open, and a partner cannot download the ciphertext before that open. Web and Android show an eight-second viewer after a local decrypt. iOS and a live Snap between devices were not tested. See `docs/SNAPS_IMPLEMENTATION_REPORT.md`.

The web app now has a shared navigation shell and a separate light theme. Chat, connect, devices, and settings use it. Android and iOS screens were not redrawn. See `docs/UI_IMPLEMENTATION_REPORT.md`.

Push stays on the existing outbox. Bodies are limited to generic labels, and a hidden chat tab can show “New message” or “Incoming call”. Live FCM, APNs, and Web Push delivery are not configured, and the OCI stack does not run the push worker. See `docs/NOTIFICATIONS_IMPLEMENTATION_REPORT.md`.

**Scope focus:** Modules 01–100 (Foundation → Final Production Audit)  
**Production status:** NOT READY for public launch. Controlled beta only, with the conditions in `docs/PRODUCTION_READINESS_MASTER_AUDIT.md`. The 2026-10-02 matrix in `docs/FINAL_AUDIT_REPORT.md` is not the current verdict.

> Full 01–100 status matrix (IMPLEMENTED / PARTIAL / BLOCKED / NOT VERIFIED): **`docs/FINAL_AUDIT_REPORT.md` §2**.

## Current architecture

```text
quepii/
├── apps/api          Fastify + PostgreSQL + Redis + WebSocket
├── apps/web          Next.js client (auth, connect+QR, chat E2EE, devices, settings)
├── apps/mobile       React Native / Expo + SecureStore key material
├── apps/worker       Retention / deletion / snap expiry jobs
├── packages/*        types, validation, config, crypto (X3DH v1), protocol, api-client, shared, ui
├── database/migrations
├── infrastructure/
├── tests/ (+ apps/api/tests)
└── docs/             product + security normative specs
```

**Stack:** pnpm + Turborepo, Node 22 TypeScript, PostgreSQL 16, Redis 7. The live OCI compose stores media on a local volume (`MEDIA_STORAGE=local`). S3 settings in that file are unused placeholders.

---

# Module 01 — Foundation

**Status:** PERFECT (for current milestone)

### Completed
- Monorepo preserved (apps + packages + database + infra + CI)
- Shared types (`@quepii/types`) including User/Device/Session/Privacy/Security settings
- Runtime validation at trust boundaries (`@quepii/validation` + Zod)
- Stable API error contract `{ error: { code, message, requestId } }` with production detail stripping
- Rate-limit errors map to `RATE_LIMITED` / 429 (not 500)
- Request IDs via Fastify `genReqId` + `X-Request-ID`
- Structured logging; unhandled errors log name/message only (no secrets/bodies)

### Evidence
- `apps/api/src/shared/errors.ts`, `apps/api/src/main.ts`, `package.json`, `packages/types`

---

# Module 02 — Configuration

**Status:** PERFECT (for current milestone)

### Completed
- Central `loadConfig()` via `@quepii/config` (Zod, fail-closed)
- Auth-specific rate limit knobs: `AUTH_RATE_LIMIT_*` (raised for local test suites)
- `REQUIRE_EMAIL_VERIFICATION` (defaults on for staging/production)
- `.env.test` / `.env.test.example` for high test rate limits

### Evidence
- `packages/config/src/index.ts`, `.env.example`, `.env.test.example`

---

# Module 03 — Database & Data Integrity

**Status:** PERFECT (for Modules 01–10 scope)

### Completed
- PostgreSQL migration `001_initial_schema.sql` for users/sessions/devices/connections/messages/prekeys/security_events
- Unique constraints: email/username, refresh token hash, one active partner membership, device identity key
- One-time prekey consume uses `FOR UPDATE SKIP LOCKED`

### Tests
- `apps/api/tests/integration/database-integrity.test.ts`
- One-partner concurrency test

---

# Module 04 — Authentication

**Status:** PERFECT for milestone (email delivery deferred)

### Completed
- Register/login/refresh/logout/logout-all
- Device-bound JWT + hashed refresh rotation + reuse detection
- Login accepts `one_time_pre_keys` and persists them
- Revoked devices cannot refresh / call protected APIs

### Remaining
- Password reset API, out-of-band email transport, WebAuthn (OD-002/003)

---

# Module 05 — Account & Profile

**Status:** PERFECT (for milestone; profile media deferred)

### Completed
- GET/PATCH `/v1/me`, privacy/security/notification settings, account deletion

---

# Module 06 — Device Management

**Status:** NEEDS_PERFECTION

### Completed
- Distinct devices per installation; multi-device per user
- Registration at login + `POST /v1/devices`
- List devices with non-sensitive metadata + `is_current`
- Revoke: device status, sessions, push tokens, security event
- Auth middleware rejects non-active devices
- Web devices UI; mobile SecureStore device id binding

### Remaining
- `suspended` / soft-delete statuses in schema (today: `active|revoked`)
- Step-up reauth for revoke-all / security-sensitive device actions
- Full device verification UX (safety-number compare UI)

### Tests
- `devices-e2ee.test.ts` (revoke → refresh/send rejected)
- Auth device ownership tests

### Security risk
- Low residual: revoke does not wipe peer session caches on other devices (client must fail closed on crypto)

---

# Module 07 — Cryptographic Identity

**Status:** NEEDS_PERFECTION

### Completed
- Ed25519 identity (default) + X25519 agreement via Edwards→Montgomery
- Signed prekeys with verifiable Ed25519 signatures
- One-time prekey upload/consume
- Public bundle fetch authorized to self/partner only
- Private keys client-only (IndexedDB web / SecureStore mobile)
- Key inventory documented in `docs/MODULES_06_10.md`

### Remaining
- WebAuthn-wrapped / non-extractable Web Crypto storage (OD-003)
- libsignal identity format Gate 1
- Explicit key version rows beyond SPK rotate endpoint

### Tests
- `packages/crypto` identity + SPK verification + substitution rejection

---

# Module 08 — E2EE Session Management

**Status:** PARTIAL → **NEEDS_PERFECTION** (Quepii Session v1)

### Completed
- `X3DHSessionProtocol`: Signal X3DH + symmetric-key ratchet via `@noble/*`
- Explicit session states; replay counters; tamper fail-closed
- No plaintext fallback
- Initiator/responder chain role separation
- Replaces discarded random message-key chat path

### Remaining / Gate 1
- Full DH Double Ratchet via libsignal (CRYPTOGRAPHY_SPEC Gate 1)
- Persistent session store across web reloads (today: memory sessions + durable identity)
- Multi-device session fan-out authorization UX

### Tests
- Unit: round-trip, replay, tamper, key substitution
- Security: end-to-end ciphertext path with sentinel

---

# Module 09 — Couple Connection

**Status:** PERFECT for milestone

### Completed
- One-partner invariant (TX + `FOR UPDATE` + unique membership)
- Single-use hashed invite tokens with TTL
- Concurrent acceptance tested
- Disconnect clears `active_connection_id`
- QR encodes invite token JSON only (no secrets)
- `GET /v1/connection/devices` partner device directory

### Remaining
- Richer PENDING/DECLINED state machine beyond invite→connected (product polish)
- Reconnection crypto boundary UI messaging

### Tests
- Concurrency, invite reuse, disconnect, existing integration suite

---

# Module 10 — Messaging

**Status:** NEEDS_PERFECTION

### Completed
- Ciphertext-only API; client encrypt before send
- Authorization: active device + active connection + recipient scoping
- Idempotency via message_id
- Ciphertext size bounds on validation schema
- Sync returns envelopes without plaintext
- Web chat: partner device discovery → X3DH → encrypt/decrypt render
- Sentinel plaintext absent from API responses

### Remaining
- Full offline sync (Module 11)
- Delivery/read realtime (Module 25)
- Media types (Module 12+)

### Tests
- `devices-e2ee.test.ts` E2EE + IDOR + tamper/replay
- `auth-connection-messages.test.ts`

---

## Modules 06–10 status matrix

| Module | Area | Status | Evidence | Tests | Security Risk | Remaining Work |
| ------ | ---- | ------ | -------- | ----- | ------------- | -------------- |
| 06 | Device Management | NEEDS_PERFECTION | devices routes, auth middleware, web UI | security revoke | Low | suspended status, step-up reauth |
| 07 | Cryptographic Identity | NEEDS_PERFECTION | Ed25519+X3DH material, keystore | crypto unit | Medium until WebAuthn wrap | Gate 1 libsignal identity |
| 08 | E2EE Sessions | NEEDS_PERFECTION | X3DHSessionProtocol | crypto + e2ee security | Medium vs full DR | libsignal Gate 1, durable sessions |
| 09 | Couple Connection | PERFECT (milestone) | connections service + QR | concurrency + reuse | Low | richer state machine |
| 10 | Messaging | NEEDS_PERFECTION | messages service + web chat | e2ee + integration | Low for text E2EE | sync/realtime/media modules |

---

# Module 11 — Message Synchronization

**Status:** NEEDS_PERFECTION

### Completed
- Opaque sync cursors (`base64url` JSON); cross-conversation cursor rejected
- `GET /v1/sync`, conversation `/messages` + `/sync`
- Tombstones for deleted/expired messages
- Delivery ack aliases (`/delivery`, `/ack`)
- `device_sync_cursors` resume bookmark
- Ordering by `(server_received_at, id)`

### Remaining
- Multi-device fan-out history authorization UX
- Full offline queue (Module 23)

### Tests
- `sync-media-snaps.test.ts`, `sync-cursor.test.ts`

---

# Module 12 — Media & File Transfer

**Status:** NEEDS_PERFECTION

### Completed
- Client encrypt → upload-session → PUT ciphertext → complete (server hash verify)
- `MEDIA_STORAGE=local|s3`; opaque object keys
- Download auth: owner or active partner connection
- Size limits per kind; link message↔media
- Web `encryptAndUploadMedia` helper

### Remaining
- Multipart/chunked resume for large video
- S3 object GC after DB soft-delete (worker marks deleted; blob unlink for local)

### Tests
- Media sentinel + IDOR security tests

---

# Module 13 — Voice Notes

**Status:** NEEDS_PERFECTION

### Completed
- `kind=voice_note` media path + `message_type=voice_note`
- Duration limit (180s) + size limit
- Web MediaRecorder → encrypt → upload → E2EE envelope

### Remaining
- Pause/resume UI polish; discard temp blob hygiene hardening on mobile

---

# Module 14 — Stickers & Reactions

**Status:** NEEDS_PERFECTION (mobile UI IMPLEMENTED — Module 53)

### Completed
- Builtin sticker pack seed + `GET /v1/stickers/packs*`
- Opaque `sticker_key` (no remote URLs)
- Sticker/reaction as E2EE message types with conversation authorization
- Web sticker buttons
- Mobile `StickerPicker` + `ReactionBar` via outbox/E2EE (`docs/MODULE_53_MOBILE_STICKERS_REACTIONS.md`)

### Remaining
- Web reaction toggle UX
- Custom sticker packs (product P3)
- Device E2E for sticker/reaction journeys

---

# Module 15 — Snaps

**Status:** NEEDS_PERFECTION (mobile send/open IMPLEMENTED — Module 54)

### Completed
- Create/list/open/ack/delete APIs
- Atomic view-once open (`FOR UPDATE`); concurrent open → one winner
- Server expiry + worker soft-delete snap + media
- Web snap file attach path
- Mobile snap mode + `SnapViewer` + in-memory decrypt (`docs/MODULE_54_MOBILE_SNAPS.md`)

### Remaining / documented limits
- Screenshot prevention not guaranteed
- Already-downloaded content cannot be remotely destroyed
- Dedicated camera capture; video snaps; web openSnap UX

### Tests
- Snap race/replay/expire/unauthorized

---

## Modules 43–47 — Reliability foundation (2026-10-02)

| Module | Area | Status | Evidence |
| ------ | ---- | ------ | -------- |
| 43 | Offline outbox | IMPLEMENTED | `offline-queue` v2 + `outbox-controller` |
| 44 | Durable E2EE sessions | IMPLEMENTED | `IndexedDbSessionStore` / `SecureSessionStore` |
| 45 | Message sync recovery | IMPLEMENTED | `chat-sync` + `sync-state` |
| 46 | Local storage lifecycle | IMPLEMENTED | inventory + logout wipe |
| 47 | Failure-state UX | IMPLEMENTED | `AsyncStateView` + chat wiring |

Full report: `docs/MODULES_43_47_IMPLEMENTATION_REPORT.md`.

## Modules 48–52 — Mobile product journeys (2026-10-02)

| Module | Area | Status | Evidence |
| ------ | ---- | ------ | -------- |
| 48 | Mobile auth / onboarding | IMPLEMENTED | boot gate + SecureStore session |
| 49 | Mobile couple connection | IMPLEMENTED | invite/QR/deep link |
| 50 | Mobile chat | IMPLEMENTED | E2EE + outbox + WS sync |
| 51 | Mobile media | IMPLEMENTED | encrypt-before-upload |
| 52 | Mobile voice notes | IMPLEMENTED | expo-av + media pipeline |

Full report: `docs/MODULES_48_52_IMPLEMENTATION_REPORT.md`.

## Modules 53–57 — Mobile stickers / snaps / notifications / lock / shield (2026-10-02)

| Module | Area | Status | Evidence |
| ------ | ---- | ------ | -------- |
| 53 | Stickers & reactions | PARTIAL | Mobile picker/reactions; web reaction UI open |
| 54 | Mobile snaps | PARTIAL | Send/open viewer; camera/video polish open |
| 55 | Notifications | PARTIAL | Token register + privacy payloads; FCM/APNs adapters open |
| 56 | App lock & biometrics | PARTIAL | State machine + LocalAuthentication; device E2E open |
| 57 | Privacy shield | PARTIAL | Overlay + FLAG_SECURE; switcher capture NOT VERIFIED |

Full report: `docs/MODULES_53_57_IMPLEMENTATION_REPORT.md`.

## Modules 58–62 — Devices / mobile harden / web auth / connect / chat (2026-10-02)

| Module | Area | Status | Evidence |
| ------ | ---- | ------ | -------- |
| 58 | Mobile device management | PARTIAL | `app/devices.tsx` + revoke; E2E open |
| 59 | Mobile security hardening | PARTIAL | storage inventory; pinning deferred |
| 60 | Web auth & session | PARTIAL | refresh single-flight + auth-state |
| 61 | Web couple connection | PARTIAL | cancel/disconnect/`/connect/[token]` |
| 62 | Web chat completion | PARTIAL | reactions + delivery ack |

Full report: `docs/MODULES_58_62_IMPLEMENTATION_REPORT.md`.

## Modules 63–67 — Media / privacy / realtime / push / WebRTC (2026-10-02)

| Module | Area | Status | Evidence |
| ------ | ---- | ------ | -------- |
| 63 | Web media & voice | PARTIAL | validate/viewer/recorder; browser E2E open |
| 64 | Web privacy & security | PARTIAL | SessionEnded + existing shield/CSP |
| 65 | Realtime infrastructure | PARTIAL | ws-lifecycle + mobile ping |
| 66 | Push worker & providers | PARTIAL | FCM/APNs/Expo/WebPush adapters; live E2E open |
| 67 | WebRTC calling | PARTIAL | RTCPeerConnection web; mobile client open |

Full report: `docs/MODULES_63_67_IMPLEMENTATION_REPORT.md`.

## Modules 11–15 status matrix

| Module | Area | Status | Evidence | Tests | Security Risk | Remaining Work |
| ------ | ---- | ------ | -------- | ----- | ------------- | -------------- |
| 11 | Message Sync | NEEDS_PERFECTION | sync routes/cursors + Module 45 client | security + unit | Low | multi-device offline E2E |
| 12 | Media/File | NEEDS_PERFECTION | media module + storage | security | Low–Med | chunked upload, S3 GC |
| 13 | Voice Notes | NEEDS_PERFECTION | voice_note media kind + UI | via media tests | Low | mobile polish |
| 14 | Stickers/Reactions | NEEDS_PERFECTION | sticker routes + mobile Module 53 UI | unit + security | Low | web reaction UX |
| 15 | Snaps | NEEDS_PERFECTION | snaps module + mobile Module 54 | concurrency + unit | Low | web open; camera polish |

## Modules 16–20 (Social / Presence / Push / Calls / Privacy)

### 16 Social links
- Client-side URL parse + safe cards; `POST /v1/link-preview` is **local_only** (no SSRF fetch)
- Provider abstraction in `@quepii/shared` (`SocialLinkProvider`)

### 17 Presence & typing
- Redis TTL presence + typing; WS handlers; couple-scoped; multi-device aggregate

### 18 Notifications
- Push token register/revoke; minimal outbox payloads; privacy_mode full/generic/hidden
- Message send triggers NEW_MESSAGE push without plaintext
- Mobile Expo token registration, deep links, foreground suppress (Module 55)

### 19 Calling
- Call create/signal/end/reject + TURN credentials API; WS `call.signal`
- Couple authz; stranger signaling rejected

### 20 Privacy & app lock
- `auto_lock_timeout_seconds`, `lock_on_background` columns
- Web PrivacyShield; mobile SecureStore PIN + AppState lock
- Native biometrics via `expo-local-authentication` + privacy shield overlay (Modules 56–57)
- Screenshot prevention explicitly non-absolute

### Modules 16–20 status matrix

| Module | Area | Previous | Final | Evidence | Tests | Security Risk |
| ------ | ---- | -------- | ----- | -------- | ----- | ------------- |
| 16 | URL parsing | IMPLEMENT | NEEDS_PERFECTION | `packages/shared/src/links.ts` | shared unit + security | Low |
| 16 | Social previews | IMPLEMENT | NEEDS_PERFECTION | local_only preview API | security | Low (no server fetch) |
| 17 | Presence | PARTIAL | NEEDS_PERFECTION | Redis + WS + REST | security | Low |
| 17 | Typing | PARTIAL | NEEDS_PERFECTION | ephemeral Redis + rate limit | security | Low |
| 18 | Push | IMPLEMENT | NEEDS_PERFECTION | outbox sink; mobile register (55); adapters TBD | security | Low–Med (provider wiring) |
| 18 | Notification privacy | PARTIAL | NEEDS_PERFECTION | privacy_mode + mobile prefs (55) | security | Low |
| 19 | Audio calling | IMPLEMENT | NEEDS_PERFECTION | signaling + TURN | security | Med (media UI thin) |
| 19 | Video calling | IMPLEMENT | NEEDS_PERFECTION | same path, call_type=video | security | Med |
| 19 | TURN | IMPLEMENT | NEEDS_PERFECTION | short-lived credentials | security | Low if env secrets set |
| 20 | App lock | IMPLEMENT | NEEDS_PERFECTION | web + mobile PIN/biometric (56) | unit | Med (device E2E open) |
| 20 | Background privacy | IMPLEMENT | NEEDS_PERFECTION | shield overlay (57) + web blur | unit/manual | Med (browser/iOS limits) |
| 20 | Screenshot protection | PARTIAL | NEEDS_PERFECTION | FLAG_SECURE where available | docs | High residual (platform) |

## Modules 21–25 (Web/Mobile Security, Offline, Blocking, Realtime)

| Module | Area | Previous | Final | Evidence | Tests | Security Risk |
| ------ | ---- | -------- | ----- | -------- | ----- | ------------- |
| 21 | CSP | PARTIAL | NEEDS_PERFECTION | `next.config.ts` | web unit + sec | Low |
| 21 | XSS | NEEDS_PERFECTION | NEEDS_PERFECTION | no dang. HTML; React text | sec | Low |
| 21 | WebAuthn | PARTIAL | PARTIAL | unlock helper only | manual | Med |
| 21 | WebRTC | PARTIAL | NEEDS_PERFECTION | signaling authz | sec 19/25 | Med |
| 22 | Android storage | PARTIAL | NEEDS_PERFECTION | SecureStore wrapper | unit deep-link | Low–Med |
| 22 | iOS storage | PARTIAL | NEEDS_PERFECTION | Keychain via SecureStore | docs | Low–Med |
| 22 | Network security | IMPLEMENT | NEEDS_PERFECTION | cleartext off | config | Low |
| 22 | Deep links | IMPLEMENT | NEEDS_PERFECTION | allowlist | sec | Low |
| 23 | Local DB | PARTIAL | NEEDS_PERFECTION | crypto IDB + outbox | web | Med (browser) |
| 23 | Offline queue | IMPLEMENT | NEEDS_PERFECTION | ciphertext outbox | manual/e2e | Low |
| 23 | Media cache | PARTIAL | PARTIAL | no durable plaintext cache | — | Med |
| 23 | Device revocation | PARTIAL | NEEDS_PERFECTION | WS close + wipe helpers | sec | Low |
| 24 | Blocking | IMPLEMENT | NEEDS_PERFECTION | routes + enforcement | sec | Low |
| 24 | Reporting | IMPLEMENT | NEEDS_PERFECTION | partner-scoped | sec | Low |
| 25 | WebSocket | PARTIAL | NEEDS_PERFECTION | auth + RL + envelope | sec | Low |
| 25 | Presence | NEEDS_PERFECTION | NEEDS_PERFECTION | block-aware | sec | Low |
| 25 | Event authorization | PARTIAL | NEEDS_PERFECTION | couple + block | sec | Low |
| 25 | Scaling | IMPLEMENT | NEEDS_PERFECTION | Redis fan-out | sec | Med (ops) |

See `docs/MODULES_21_25.md`.

## Modules 26–30 (API / Backend / Storage / Observability / Jobs)

| Module | Area | Status | Evidence | Tests | Security Risk | Remaining Work |
| ------ | ---- | ------ | -------- | ----- | ------------- | -------------- |
| 26 | API Security | NEEDS_PERFECTION | helmet/CORS/RL/`parseUuidParam`/no-store; `docs/API_SECURITY.md` | `modules-26-30` + prior IDOR | Low | Prod RL tuning |
| 27 | Backend Security | NEEDS_PERFECTION | no shell; SSRF local_only; service authz; `docs/BACKEND_SECURITY.md` | SQLi path + SSRF + WS | Low–Med (Redis AUTH ops) | Redis AUTH/TLS in deploy |
| 28 | Storage Security | NEEDS_PERFECTION | ciphertext media; worker GC; `docs/STORAGE_SECURITY.md` | media IDOR + storage sentinel | Low–Med (bucket policy ops) | IaC private bucket verify |
| 29 | Observability & Audit | NEEDS_PERFECTION | Pino redact; security/audit events; `/v1/health/metrics` | events + metrics tests | Low | OTel + alert rules |
| 30 | Background Jobs | NEEDS_PERFECTION | worker tick; SKIP LOCKED deletion; push drain; `docs/BACKGROUND_JOBS.md` | snap expire + outbox sentinel | Low | Provider adapters; richer backoff |

### Completed in this pass
- UUID path validation across resource routes
- Cache-Control `no-store`; privacy-safe metrics
- Audit helper + security event listing API
- Worker: media GC (`object_key`), push outbox drain + sentinel reject, deletion claim/DLQ
- Attack tests + E2EE boundary sentinels `QUEPII_PRIVATE_BOUNDARY_26_30_SENTINEL_12345` / `QUEPII_STORAGE_PRIVATE_SENTINEL_26_30`
- Report: `docs/MODULES_26_30_IMPLEMENTATION_REPORT.md`

### Test evidence
```text
pnpm --filter @quepii/api test:security  →  64/64 pass (includes Modules 36–42)
```

## Modules 31–35 (Testing / Perf / CI / Infra / DR)

| Module | Area | Status | Evidence | Tests | Findings | Remaining Work |
| ------ | ---- | ------ | -------- | ----- | -------- | -------------- |
| 31 | Testing & Quality | NEEDS_PERFECTION | `docs/TESTING_STRATEGY.md`; worker job-policy tests; sentinel 31–42 | security 64/64; worker 3/3 | Mobile/web E2E gaps | Playwright/Detox |
| 32 | Performance & Reliability | PARTIAL | `scripts/perf/baseline.mjs`; measured P50/P95 | sync limit + ready tests | WS/load UNKNOWN at scale | Auth journey load |
| 33 | CI/CD & Supply Chain | NEEDS_PERFECTION | hardened `ci.yml`; gitleaks; Dependabot; Fastify 5.12.2; Docker build OK | CI gates | Audit CVEs remaining; Trivy absent | Triage audit; SHA-pin actions |
| 34 | Infrastructure & OCI | PARTIAL | `docs/OCI_INFRASTRUCTURE.md`; prod compose example; non-root images | container inspect | Terraform empty; OCI NSG UNKNOWN | Commit/apply IaC |
| 35 | Backup & DR | NEEDS_PERFECTION | backup/restore scripts; drill RESTORE_OK 1s | restore verify | Object failover UNKNOWN | Scheduled OCI backups |

See `docs/MODULES_31_35_IMPLEMENTATION_REPORT.md`.

## Modules 36–40 (Admin / UX / A11y / Docs / Security Validation)

| Module | Area | Status | Evidence | Tests | Security Risk | Remaining Work |
| ------ | ---- | ------ | -------- | ----- | ------------- | -------------- |
| 36 | Admin RBAC & ops | NEEDS_PERFECTION | `modules/admin/*`, migration `004`, `docs/ADMIN_OPERATIONS.md` | modules-36-40 | Low–Med (no MFA yet) | WebAuthn/TOTP; admin UI |
| 36 | Step-up / audit / maintenance | NEEDS_PERFECTION | step-up perms; `maintenanceGate`; audit_events | modules-36-40 | Low | actor_admin_id column |
| 37 | UX/UI completion | NEEDS_PERFECTION | web auth/connect/chat/settings; `docs/UX_UI_COMPLETION.md` | manual | Low | Media/call polish; E2E |
| 38 | Accessibility | NEEDS_PERFECTION | skip link, labels, chat log, reduced motion; `docs/ACCESSIBILITY.md` | manual/code | Low | axe CI; SR matrix |
| 39 | Documentation | NEEDS_PERFECTION | `docs/DOCUMENTATION_INDEX.md` + module docs | n/a | n/a | Keep in sync |
| 40 | Security validation | NEEDS_PERFECTION | `docs/SECURITY_VALIDATION_REPORT.md`; sentinel 36–40 | modules-36-40 + prior | Low (code); Med (ops) | Ext. pen-test; OCI evidence |

See `docs/MODULES_36_40_IMPLEMENTATION_REPORT.md`.

### Completed in this pass
- Separate `admin_accounts` / admin JWT audience `quepii-admin`
- RBAC + password step-up for privileged mutations
- Account suspend/restore, device revoke, ops dashboard, feature flags, maintenance mode
- Chat/auth a11y semantics; documentation index + validation report
- Security regression tests for admin IDOR/RBAC/step-up/E2EE sentinel

## Modules 41–42 (Production Readiness / Final Audit)

| Module | Area | Status | Evidence | Tests | Remaining |
| ------ | ---- | ------ | -------- | ----- | --------- |
| 41 | Production readiness | NEEDS_PERFECTION | env inventory, IR, go-live checklist, smoke | smoke + restore RESTORE_OK | OCI/Vault/alerts |
| 42 | Final audit | NEEDS_PERFECTION | `FINAL_AUDIT_REPORT.md` 01–42 matrix | security 64/64 + sentinel 42 | Ext. pen-test; live OCI |

See `docs/MODULES_41_42_IMPLEMENTATION_REPORT.md`.

### Test evidence (final)
```text
pnpm --filter @quepii/api test:security  →  64/64 pass
pnpm smoke / smoke:full                  →  SMOKE_OK
pnpm backup:restore-verify               →  RESTORE_OK (1s local)
```

## Modules 83–87 (Monitoring / CI / Release / E2E / Load)

| Module | Area | Status | Evidence | Tests | Remaining |
| ------ | ---- | ------ | -------- | ----- | --------- |
| 83 | Production monitoring & alerts | PARTIAL | observability metrics/health/alerts/SLO | redact 5/5; alert-selftest | Live Grafana/OCI paging |
| 84 | CI security enforcement | PARTIAL | SECURITY_GATE; sast/iac/sbom; Trivy in CI | gate EXCEPTION (time-bound) | Clear CVEs; GH Actions evidence |
| 85 | Branch protection & release | PARTIAL | CODEOWNERS; release.yml; RELEASE_PROCESS | n/a | Enforce protection in GitHub org |
| 86 | Automated E2E | PARTIAL | API e2e journeys; Maestro/Playwright scaffold | e2e 4/4 | Device/browser farms |
| 87 | Backend load testing | PARTIAL | load profiles + k6 smoke | baseline OBSERVED | WS/soak at scale; staging |

See `docs/MODULES_83_87_IMPLEMENTATION_REPORT.md`.

## Modules 88–92 (Performance / UI Consistency / UX Completion)

| Module | Area | Status | Evidence | Tests | Remaining |
| ------ | ---- | ------ | -------- | ----- | --------- |
| 88 | Mobile performance | PARTIAL | FlatList windowing; WS debounce; media open | mobile typecheck | Device FPS/memory |
| 89 | Web performance | PARTIAL | chat window/layout; budgets script | web typecheck; 28 unit | Lighthouse/CWV |
| 90 | Cross-platform UI | PARTIAL | `@quepii/tokens`; DESIGN_SYSTEM.md | tokens 2/2 | Light theme; visual regression |
| 91 | Mobile UX completion | PARTIAL | receive media/voice actions; shared copy | typecheck | Maestro; CallKit polish |
| 92 | Web UX completion | PARTIAL | chat shell; #main; copy consistency | web tests | axe CI; Playwright |

See `docs/MODULES_88_92_IMPLEMENTATION_REPORT.md`.

## Modules 93–97 (Journeys / State / Contracts / A11y / Mobile Acceptance)

| Module | Area | Status | Evidence | Tests | Remaining |
| ------ | ---- | ------ | -------- | ----- | --------- |
| 93 | E2E user journeys | PARTIAL | `tests/e2e/modules-93-journeys.test.ts` + matrix | e2e 9/9 | Device/UI cross-platform |
| 94 | Frontend state audit | PARTIAL | auth transitions; state matrix | auth-state 3/3 | Centralize remaining UI flags |
| 95 | API↔frontend contracts | PARTIAL | contract suite + matrix | contract 6/6 | OpenAPI drift gate |
| 96 | Accessibility | PARTIAL | `a11y:selftest` in CI | A11Y_SELFTEST_OK | VoiceOver/TalkBack manual |
| 97 | Mobile production acceptance | NOT VERIFIED | checklist doc; API evidence only | typecheck | Physical devices / store |

See `docs/MODULES_93_97_IMPLEMENTATION_REPORT.md`.

## Modules 98–100 (Web Acceptance / Cross-Platform Regression / Final Audit)

| Module | Area | Status | Evidence | Tests | Remaining |
| ------ | ---- | ------ | -------- | ----- | --------- |
| 98 | Web production acceptance | PARTIAL | `MODULE_98_*`; `acceptance:web` | build+29 unit | Browsers/deploy HTTPS |
| 99 | Cross-platform regression | PARTIAL | matrices + crypto interop + CI | security 71/71; crypto 14/14 | Device farms |
| 100 | Final production audit | IMPLEMENTED | FINAL_* + readiness | evidence index | OCI/prod proofs |

See `docs/MODULE_98_WEB_PRODUCTION_ACCEPTANCE.md`, `docs/MODULE_99_CROSS_PLATFORM_REGRESSION_SUITE.md`, `docs/MODULE_100_FINAL_PRODUCTION_AUDIT.md`.

### Test evidence (Modules 98–100 gate)

```text
pnpm --filter @quepii/api test:security     →  71/71 pass
pnpm --filter @quepii/api test:e2e          →  9/9 pass
pnpm --filter @quepii/api test:contract     →  6/6 pass
pnpm --filter @quepii/api test:regression   →  2/2 pass
pnpm --filter @quepii/crypto test           →  14/14 pass
pnpm --filter @quepii/web test              →  29/29 pass
pnpm --filter @quepii/web build             →  PASS
pnpm acceptance:web                         →  PASS_WITH_NOT_VERIFIED
pnpm a11y:selftest                          →  A11Y_SELFTEST_OK
```

## Later / blocked

| Feature | Status |
|---------|--------|
| libsignal full Double Ratchet | BLOCKED on Gate 1 |
| Production FCM/APNs/Web Push adapters | Outbox privacy fixed; live delivery NOT VERIFIED |
| Native FLAG_SECURE / CallKit / LocalAuthentication | Documented follow-up |
| HttpOnly cookie session migration | Documented follow-up |
| Certificate pinning with rotation | Deferred (ops) |
| Admin WebAuthn / TOTP MFA | PARTIAL (flag present, enforcement incomplete) |
| OCI Terraform live apply / NSG evidence | PARTIAL code / NOT VERIFIED live |
| Live production alerting / branch protection | NOT VERIFIED |

## Open decisions

See `docs/OPEN_DECISIONS.md`. Relevant: OD-002, OD-003, OD-007, OD-006.

## Module docs

- `docs/MODULES_06_10.md` — devices/crypto/E2EE/connection/messaging
- `docs/MODULES_11_15.md` — sync/media/voice/stickers/snaps
- `docs/MODULES_16_20.md` — links/presence/push/calls/privacy
- `docs/MODULES_21_25.md` — web/mobile/offline/block/realtime
- `docs/MODULES_26_30_IMPLEMENTATION_REPORT.md` — API/backend/storage/obs/jobs
- `docs/MODULES_31_35_IMPLEMENTATION_REPORT.md` — testing/perf/CI/infra/DR
- `docs/TESTING_STRATEGY.md`
- `docs/PERFORMANCE_RELIABILITY.md`
- `docs/CI_CD_SECURITY.md`
- `docs/OCI_INFRASTRUCTURE.md`
- `docs/DISASTER_RECOVERY_RUNBOOK.md`
- `docs/API_SECURITY.md`
- `docs/BACKEND_SECURITY.md`
- `docs/STORAGE_SECURITY.md`
- `docs/OBSERVABILITY_AUDIT.md`
- `docs/BACKGROUND_JOBS.md`
- `docs/ADMIN_OPERATIONS.md`
- `docs/UX_UI_COMPLETION.md`
- `docs/ACCESSIBILITY.md`
- `docs/DOCUMENTATION_INDEX.md`
- `docs/SECURITY_VALIDATION_REPORT.md`
- `docs/MODULES_36_40_IMPLEMENTATION_REPORT.md`
- `docs/MODULES_41_42_IMPLEMENTATION_REPORT.md`
- `docs/MODULES_43_47_IMPLEMENTATION_REPORT.md`
- `docs/MODULE_43_OFFLINE_RELIABILITY.md`
- `docs/MODULE_44_E2EE_SESSION_STORAGE.md`
- `docs/MODULE_45_MESSAGE_SYNCHRONIZATION.md`
- `docs/MODULE_46_LOCAL_STORAGE_SECURITY.md`
- `docs/MODULE_47_FAILURE_STATE_UX.md`
- `docs/FINAL_AUDIT_REPORT.md`
- `docs/FINAL_FINDINGS_REGISTER.md`
- `docs/FINAL_EVIDENCE_INDEX.md`
- `docs/MODULE_98_WEB_PRODUCTION_ACCEPTANCE.md`
- `docs/MODULE_99_CROSS_PLATFORM_REGRESSION_SUITE.md`
- `docs/MODULE_100_FINAL_PRODUCTION_AUDIT.md`
- `docs/PRODUCTION_ENV_INVENTORY.md`
- `docs/INCIDENT_RESPONSE_RUNBOOK.md`
- `docs/RELEASE_GO_LIVE_CHECKLIST.md`
- `docs/SOCIAL_LINK_SECURITY.md`
- `docs/PRESENCE_ARCHITECTURE.md`
- `docs/NOTIFICATION_SECURITY.md`
- `docs/CALLING_ARCHITECTURE.md`
- `docs/PRIVACY_ARCHITECTURE.md`
