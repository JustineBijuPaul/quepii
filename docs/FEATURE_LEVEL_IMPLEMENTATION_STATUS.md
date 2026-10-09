# Quepii Feature-Level Implementation Status

> **2026-10-09:** Historical gap list (2026-10-02). Several rows are stale: offline flush, push adapters, and client WebRTC have since been wired. They are still not production-verified. Current verdict: `docs/PRODUCTION_READINESS_MASTER_AUDIT.md`.

| Field | Value |
| ----- | ----- |
| **Audit Commit** | `1e734bde97ea8b864bb197c301a8cf1ff49668ef` |
| **Audit Date** | 2026-10-02 UTC |
| **Working Tree** | **DIRTY** — uncommitted audit docs: `docs/COMPREHENSIVE_IMPLEMENTATION_STATUS.md` (untracked), `docs/DOCUMENTATION_INDEX.md` (modified); application tree otherwise matches commit |
| **Auditor** | Feature-level gap audit (code-first) |
| **Parent audit** | `docs/COMPREHENSIVE_IMPLEMENTATION_STATUS.md` |
| **Method** | Evidence priority: code → tests → config → migrations → CI → infra → docs |
| **Application changes** | None (audit-only) |

**Vocabulary:** `IMPLEMENTED` · `PARTIAL` · `NOT IMPLEMENTED` · `BLOCKED` · `NOT VERIFIED` · `BROKEN` · `DEFERRED` · `NOT APPLICABLE`

**Test column:** `TESTED` · `PARTIALLY TESTED` · `NOT TESTED` (independent of implementation status)

**Priority:** `P0` · `P1` · `P2` · `P3` · Blocker = production/product blocker when marked YES

---

## Executive Summary

- Module-level “PARTIAL” hid concrete gaps: **unwired offline flush** (`flushOutbox` never called), **no client WebRTC**, **no push provider adapters**, **no email transport**, **empty Terraform**, **no Vault**, **admin MFA column-only**, **full DH Double Ratchet Gate 1**.
- Security regression **64/64 PASS** (prior audit re-run); E2EE server ciphertext path remains sound under sentinels.
- Shipping crypto = **X3DH + symmetric ratchet + limited skip/replay**. **DH ratchet / full Double Ratchet = NOT IMPLEMENTED / BLOCKED**. Session store = **IndexedDbSessionStore (web) / SecureSessionStore (mobile)** (Module 44); `MemorySessionStore` remains for unit tests only.
- OCI evidence = **compose + Caddy + shell deploy** on a VM shape; **not** managed VCN/NSG/IAM/Vault as code.
- Final production posture unchanged: **PASS WITH CONDITIONS**.

### Feature tally (this matrix)

| Status | Approx. count |
| ------ | ------------- |
| IMPLEMENTED | ~210 |
| PARTIAL | ~95 |
| NOT IMPLEMENTED | ~85 |
| BLOCKED | ~8 |
| NOT VERIFIED | ~35 |
| BROKEN | ~2 |
| DEFERRED | ~12 |
| NOT APPLICABLE | ~10 |

*(Counts are feature rows, not modules. Approximate because some features share evidence.)*

---

## 42-Module Summary

| # | Module | Dominant status | Critical feature gaps |
| - | ------ | --------------- | --------------------- |
| 01 | Foundation | IMPLEMENTED | ESLint absent |
| 02 | Configuration | PARTIAL | Vault / secret injection |
| 03 | Database | IMPLEMENTED | 003 down; prod HA NOT VERIFIED |
| 04 | Authentication | PARTIAL | Email transport; password reset; lockout |
| 05 | Account | PARTIAL | Avatar write; recovery |
| 06 | Devices | IMPLEMENTED | Suspicious-device heuristics thin |
| 07 | Crypto identity | IMPLEMENTED | Key backup; web wrap |
| 08 | E2EE | PARTIAL | DH ratchet / DR **BLOCKED**; session persistence |
| 09 | Couple | IMPLEMENTED | Reject invite explicit UX thin |
| 10 | Messaging | PARTIAL | Edit/delete/reply product APIs |
| 11 | Sync | PARTIAL | Offline flush **BROKEN** |
| 12 | Media | PARTIAL | Thumbnail gen; OCI bucket |
| 13 | Voice notes | PARTIAL | Playback/waveform; demo recorder |
| 14 | Stickers/reactions | PARTIAL | Mobile UI done (53); custom packs; web reactions |
| 15 | Snaps | IMPLEMENTED | Mobile open (54); push notify; screenshot honesty |
| 16 | Social links | IMPLEMENTED | OG fetch intentionally absent |
| 17 | Presence | PARTIAL | Last-seen product; KEYS |
| 18 | Notifications | PARTIAL | Mobile register (55); FCM/APNs adapters |
| 19 | Calling | PARTIAL | Client WebRTC **NOT IMPLEMENTED** |
| 20 | Privacy | PARTIAL | Biometrics + shield (56–57); device E2E |
| 21 | Web security | PARTIAL | HttpOnly cookies; CSP inline |
| 22 | Mobile security | PARTIAL | Pinning; FLAG_SECURE; iOS |
| 23 | Offline | BROKEN/PARTIAL | Flush never wired; mobile absent |
| 24 | Block/report | IMPLEMENTED | Admin triage UI |
| 25 | Realtime | PARTIAL | Scale NOT VERIFIED; Redis fail-open |
| 26 | API security | IMPLEMENTED | OpenAPI automation |
| 27 | Backend security | PARTIAL | Redis AUTH/TLS ops |
| 28 | Storage | PARTIAL | Public-bucket lock NOT VERIFIED |
| 29 | Observability | PARTIAL | Alerts/OTel |
| 30 | Jobs | PARTIAL | Push adapters; OCI omit worker |
| 31 | Testing | PARTIAL | E2E/load empty |
| 32 | Performance | PARTIAL | Auth/WS load |
| 33 | CI/CD | PARTIAL | Audit soft-fail; SBOM/Trivy |
| 34 | OCI | PARTIAL/BLOCKED | Terraform empty |
| 35 | Backup/DR | PARTIAL | Prod schedule/alerts/drill |
| 36 | Admin | PARTIAL | MFA; admin UI |
| 37 | UX/UI | PARTIAL | Mobile chat; calls media |
| 38 | Accessibility | PARTIAL | axe/Lighthouse |
| 39 | Documentation | PARTIAL | Drift / vocabulary |
| 40 | Security validation | PARTIAL | Ext pen-test; WebRTC |
| 41 | Production readiness | PARTIAL | Gates open |
| 42 | Final audit | PARTIAL | Feature coverage incomplete |

---

## Complete Feature Matrix

| Module | Feature | Status | Implementation Evidence | Tests | Missing | Blocker | Priority |
| ------ | ------- | ------ | ----------------------- | ----- | ------- | ------- | -------- |
| 01 | 01.1 Monorepo/workspace | IMPLEMENTED | `pnpm-workspace.yaml` | NOT TESTED | — | NO | P3 |
| 01 | 01.2 Package manager (pnpm) | IMPLEMENTED | `packageManager` field | PARTIALLY TESTED | — | NO | P3 |
| 01 | 01.3 Build system (turbo) | IMPLEMENTED | `turbo.json` | NOT TESTED | — | NO | P3 |
| 01 | 01.4 TypeScript | IMPLEMENTED | `tsconfig.base.json` | PARTIALLY TESTED | — | NO | P2 |
| 01 | 01.5 ESLint | NOT IMPLEMENTED | no eslint config in repo | NOT TESTED | Add ESLint | NO | P3 |
| 01 | 01.6 Prettier | IMPLEMENTED | `.prettierrc` | NOT TESTED | — | NO | P3 |
| 01 | 01.7 Shared packages | IMPLEMENTED | `packages/*` | TESTED | — | NO | P2 |
| 01 | 01.8 Dev scripts | IMPLEMENTED | root `package.json` | NOT TESTED | — | NO | P3 |
| 01 | 01.9 Test infrastructure | IMPLEMENTED | node:test + CI | TESTED | E2E | NO | P2 |
| 01 | 01.10 Docker | IMPLEMENTED | Dockerfiles + compose | PARTIALLY TESTED | — | NO | P2 |
| 01 | 01.11 Production builds | IMPLEMENTED | turbo build / Docker | PARTIALLY TESTED | — | NO | P2 |
| 01 | 01.12 Documentation | PARTIAL | `docs/*` extensive | NOT TESTED | Drift | NO | P3 |
| 01 | 01.13 Dependency management | PARTIAL | lockfile + Dependabot | PARTIALLY TESTED | audit hard-fail | COND | P1 |
| 01 | 01.14 Error handling | IMPLEMENTED | `AppError` / `sendError` | TESTED | — | NO | P1 |
| 01 | 01.15 Config architecture | IMPLEMENTED | `@quepii/config` | TESTED | Vault | YES | P1 |
| 02 | 02.1 Env schema | IMPLEMENTED | `packages/config/src/index.ts` | TESTED | — | NO | P1 |
| 02 | 02.2 Runtime validation | IMPLEMENTED | `loadConfig` fail-closed | TESTED | — | NO | P0 |
| 02 | 02.3 Dev environment | IMPLEMENTED | `.env.development.example` | NOT TESTED | — | NO | P3 |
| 02 | 02.4 Test environment | PARTIAL | `.env.test` **tracked in git** | PARTIALLY TESTED | Untrack secrets | NO | P2 |
| 02 | 02.5 Production environment | PARTIAL | `.env.production.example` | NOT TESTED | Live inventory | COND | P1 |
| 02 | 02.6 Secret injection | NOT IMPLEMENTED | host `.env` via deploy | NOT TESTED | Vault/KMS inject | YES | P1 |
| 02 | 02.7 Secret rotation | NOT IMPLEMENTED | docs only | NOT TESTED | Rotation runbook practice | YES | P1 |
| 02 | 02.8 Vault integration | NOT IMPLEMENTED | no code binding | NOT TESTED | OCI Vault | YES | P1 |
| 02 | 02.9 Config defaults | IMPLEMENTED | Zod defaults | TESTED | — | NO | P2 |
| 02 | 02.10 Environment isolation | PARTIAL | NODE_ENV checks | PARTIALLY TESTED | Staging proof | NO | P2 |
| 03 | 03.1 Schema | IMPLEMENTED | `001_initial_schema.sql` | TESTED | — | NO | P0 |
| 03 | 03.2 Migrations | IMPLEMENTED | 001–004 + runner | TESTED | 003 down | NO | P2 |
| 03 | 03.3 Foreign keys | IMPLEMENTED | migrations | PARTIALLY TESTED | — | NO | P1 |
| 03 | 03.4 Unique constraints | IMPLEMENTED | email, refresh hash, partner | TESTED | — | NO | P0 |
| 03 | 03.5 Indexes | IMPLEMENTED | migrations | NOT TESTED | Load EXPLAIN | NO | P2 |
| 03 | 03.6 Transactions | IMPLEMENTED | service SQL | PARTIALLY TESTED | — | NO | P1 |
| 03 | 03.7 Race protection | IMPLEMENTED | `FOR UPDATE`, unique partner | TESTED | — | NO | P0 |
| 03 | 03.8 Couple constraints | IMPLEMENTED | `user_a < user_b` + unique active | TESTED | — | NO | P0 |
| 03 | 03.9 Device constraints | IMPLEMENTED | devices FK + revoke | TESTED | — | NO | P1 |
| 03 | 03.10 Message persistence | IMPLEMENTED | `messages.ciphertext` BYTEA | TESTED | — | NO | P0 |
| 03 | 03.11 Media metadata | IMPLEMENTED | `media_objects` | TESTED | — | NO | P1 |
| 03 | 03.12 Audit records | PARTIAL | `audit_events` / `security_events` | PARTIALLY TESTED | actor_admin_id | NO | P2 |
| 03 | 03.13 Deletion | IMPLEMENTED | `deletion_jobs` + worker | PARTIALLY TESTED | — | NO | P1 |
| 03 | 03.14 Retention | PARTIAL | snap/media expires | PARTIALLY TESTED | Policy matrix | NO | P2 |
| 03 | 03.15 Backup compatibility | PARTIAL | pg_dump scripts | PARTIALLY TESTED | Prod | YES | P1 |
| 03 | 03.16 Migration deployment | PARTIAL | migrate in CI/deploy | PARTIALLY TESTED | Prod gate evidence | NO | P2 |
| 04 | 04.1 Registration | IMPLEMENTED | `POST /v1/auth/register` | TESTED | — | NO | P0 |
| 04 | 04.2 Login | IMPLEMENTED | `POST /v1/auth/login` | TESTED | — | NO | P0 |
| 04 | 04.3 Password hashing | IMPLEMENTED | argon2 | PARTIALLY TESTED | — | NO | P0 |
| 04 | 04.4 Access token | IMPLEMENTED | jose JWT | TESTED | — | NO | P0 |
| 04 | 04.5 Refresh token | IMPLEMENTED | hashed refresh + reuse detect | TESTED | — | NO | P0 |
| 04 | 04.6 Session management | IMPLEMENTED | `sessions` table | TESTED | — | NO | P0 |
| 04 | 04.7 Logout | IMPLEMENTED | logout / logout-all | TESTED | — | NO | P1 |
| 04 | 04.8 Session revocation | IMPLEMENTED | revoke paths | TESTED | — | NO | P0 |
| 04 | 04.9 OTP generation/confirm | IMPLEMENTED | hashed codes | TESTED | Transport | COND | P1 |
| 04 | 04.10 Email verification flow | PARTIAL | request/confirm APIs | PARTIALLY TESTED | Delivery | YES* | P1 |
| 04 | 04.11 Password reset (forgot) | NOT IMPLEMENTED | only `password/change` when authed | NOT TESTED | Reset tokens | COND | P1 |
| 04 | 04.12 Reset-token expiry | NOT IMPLEMENTED | — | NOT TESTED | — | COND | P1 |
| 04 | 04.13 Reset-token replay | NOT IMPLEMENTED | — | NOT TESTED | — | COND | P1 |
| 04 | 04.14 Brute-force protection | PARTIAL | rate limits only | PARTIALLY TESTED | Lockout | NO | P2 |
| 04 | 04.15 Rate limiting | IMPLEMENTED | auth + global RL | PARTIALLY TESTED | — | NO | P1 |
| 04 | 04.16 Account lockout | NOT IMPLEMENTED | no failed_attempt lock | NOT TESTED | — | NO | P2 |
| 04 | 04.17 Device binding | IMPLEMENTED | device required at login | TESTED | — | NO | P0 |
| 04 | 04.18 Auth audit events | PARTIAL | security_events | PARTIALLY TESTED | Full coverage | NO | P2 |
| 04 | 04.19 Production email provider | NOT IMPLEMENTED | no SMTP/SES/etc. | NOT TESTED | Provider | YES* | P1 |
| 05 | 05.1 Profile creation | IMPLEMENTED | register creates user | TESTED | — | NO | P1 |
| 05 | 05.2 Profile update | IMPLEMENTED | `PATCH /v1/me` | TESTED | — | NO | P1 |
| 05 | 05.3 Username | IMPLEMENTED | unique username | TESTED | — | NO | P2 |
| 05 | 05.4 Display name | IMPLEMENTED | PATCH field | TESTED | — | NO | P2 |
| 05 | 05.5 Avatar | NOT IMPLEMENTED | `profile_media_id` read-only | NOT TESTED | Write API | NO | P2 |
| 05 | 05.6 Privacy settings | IMPLEMENTED | `/v1/privacy/settings` | TESTED | — | NO | P1 |
| 05 | 05.7 Account deletion | IMPLEMENTED | `DELETE /v1/me` + jobs | TESTED | — | NO | P1 |
| 05 | 05.8 Account recovery | NOT IMPLEMENTED | — | NOT TESTED | Recovery UX | NO | P2 |
| 05 | 05.9 Data cleanup | PARTIAL | deletion worker | PARTIALLY TESTED | Completeness | NO | P1 |
| 05 | 05.10 Authorization | IMPLEMENTED | mass-assign safe | TESTED | — | NO | P0 |
| 06 | 06.1 Device registration | IMPLEMENTED | `POST /v1/devices` | TESTED | — | NO | P0 |
| 06 | 06.2 Device identity | IMPLEMENTED | identity pubkey | TESTED | — | NO | P0 |
| 06 | 06.3 Device metadata | IMPLEMENTED | platform/name fields | PARTIALLY TESTED | — | NO | P2 |
| 06 | 06.4 Device listing | IMPLEMENTED | `GET /v1/devices` | TESTED | — | NO | P1 |
| 06 | 06.5 Device revocation | IMPLEMENTED | revoke + WS 4001 | TESTED | — | NO | P0 |
| 06 | 06.6 Device logout | PARTIAL | session revoke paths | PARTIALLY TESTED | Per-device UX | NO | P2 |
| 06 | 06.7 Session/device binding | IMPLEMENTED | JWT claims + checks | TESTED | — | NO | P0 |
| 06 | 06.8 Suspicious-device handling | NOT IMPLEMENTED | no risk engine | NOT TESTED | Heuristics | NO | P3 |
| 06 | 06.9 Multi-device support | IMPLEMENTED | multiple devices/user | PARTIALLY TESTED | — | NO | P1 |
| 06 | 06.10 Device cleanup | PARTIAL | revoke + deletion jobs | PARTIALLY TESTED | — | NO | P2 |
| 07 | 07.1 Identity key generation | IMPLEMENTED | `packages/crypto` CLIENT | TESTED | — | NO | P0 |
| 07 | 07.2 Device key generation | IMPLEMENTED | CLIENT | TESTED | — | NO | P0 |
| 07 | 07.3 Public-key registration | IMPLEMENTED | prekeys API | TESTED | — | NO | P0 |
| 07 | 07.4 Private-key storage | PARTIAL | Web IDB / Mobile SecureStore CLIENT | NOT TESTED | Web wrap | NO | P1 |
| 07 | 07.5 Secure random | IMPLEMENTED | WebCrypto/Noble | PARTIALLY TESTED | — | NO | P0 |
| 07 | 07.6 Key rotation | IMPLEMENTED | `POST …/prekeys/rotate` | PARTIALLY TESTED | — | NO | P1 |
| 07 | 07.7 Key revocation | PARTIAL | via device revoke | PARTIALLY TESTED | — | NO | P1 |
| 07 | 07.8 Key verification | PARTIAL | signed prekey verify; safety-number UX thin | PARTIALLY TESTED | UX ceremony | NO | P2 |
| 07 | 07.9 Key backup/recovery | NOT IMPLEMENTED | — | NOT TESTED | Secure backup | NO | P2 |
| 07 | 07.10 Private-key server exposure | IMPLEMENTED (denied) | schemas public-only; no private columns | TESTED | — | NO | P0 |
| 08 | 08.1 X3DH | IMPLEMENTED | `X3DHSessionProtocol` | TESTED | — | NO | P0 |
| 08 | 08.2 Session establishment | IMPLEMENTED | establish from prekey bundle | TESTED | — | NO | P0 |
| 08 | 08.3 Initial shared secret | IMPLEMENTED | DH+KDF in `x3dh.ts` | TESTED | — | NO | P0 |
| 08 | 08.4 Symmetric ratchet | IMPLEMENTED | `ratchetNext` send/recv chains | TESTED | — | NO | P0 |
| 08 | 08.5 DH ratchet | NOT IMPLEMENTED | no per-message DH | NOT TESTED | Gate 1 | YES† | P1 |
| 08 | 08.6 Sending chain | IMPLEMENTED | `sendChainKey` | TESTED | — | NO | P0 |
| 08 | 08.7 Receiving chain | IMPLEMENTED | `recvChainKey` | TESTED | — | NO | P0 |
| 08 | 08.8 Message keys | IMPLEMENTED | derived then used in AES-GCM | TESTED | — | NO | P0 |
| 08 | 08.9 Key rotation (ratchet advance) | PARTIAL | symmetric only | PARTIALLY TESTED | DH steps | YES† | P1 |
| 08 | 08.10 Out-of-order messages | PARTIAL | counter skip up to 256; intermediates discarded | PARTIALLY TESTED | Skipped-key store | NO | P1 |
| 08 | 08.11 Skipped keys store | NOT IMPLEMENTED | advances chain without MK cache | NOT TESTED | MK map | NO | P1 |
| 08 | 08.12 Replay protection | IMPLEMENTED | `usedRecvCounters` | TESTED | — | NO | P0 |
| 08 | 08.13 Session persistence | IMPLEMENTED | `IndexedDbSessionStore` / `SecureSessionStore` | PARTIALLY TESTED | Browser E2E restore | NO | P1 |
| 08 | 08.14 Session recovery | NOT IMPLEMENTED | lost on reload | NOT TESTED | — | YES† | P1 |
| 08 | 08.15 Multi-device sessions | PARTIAL | per-device prekeys; client complexity | PARTIALLY TESTED | Full matrix | NO | P1 |
| 08 | 08.16 Forward secrecy | PARTIAL | ephemeral X3DH + chain advance; no DH ratchet FS | PARTIALLY TESTED | Full FS | COND | P1 |
| 08 | 08.17 Post-compromise recovery | NOT IMPLEMENTED | no DH heal | NOT TESTED | Gate 1 | YES† | P1 |
| 08 | 08.18 Double Ratchet (full) | BLOCKED | Gate 1 comments; no libsignal | NOT TESTED | libsignal | YES† | P1 |
| 09 | 09.1 Invite creation | IMPLEMENTED | `POST /v1/connection/invite` | TESTED | — | NO | P0 |
| 09 | 09.2 Invite token entropy | IMPLEMENTED | random token hashed | PARTIALLY TESTED | — | NO | P0 |
| 09 | 09.3 Invite expiry | IMPLEMENTED | TTL | TESTED | — | NO | P1 |
| 09 | 09.4 Invite replay protection | IMPLEMENTED | single-use redeem | TESTED | — | NO | P0 |
| 09 | 09.5 QR | IMPLEMENTED | web `connect/page.tsx` + qrcode | NOT TESTED | Mobile QR | NO | P2 |
| 09 | 09.6 Link sharing | PARTIAL | token paste | NOT TESTED | Deep link complete | NO | P2 |
| 09 | 09.7 Accept invite | IMPLEMENTED | redeem/accept | TESTED | — | NO | P0 |
| 09 | 09.8 Reject invite | PARTIAL | no dedicated reject; expiry/ignore | NOT TESTED | Explicit reject | NO | P3 |
| 09 | 09.9 Disconnect | IMPLEMENTED | disconnect API | TESTED | — | NO | P1 |
| 09 | 09.10 Reconnect | PARTIAL | new invite after disconnect | PARTIALLY TESTED | — | NO | P2 |
| 09 | 09.11 One-partner invariant | IMPLEMENTED | DB + service | TESTED | — | NO | P0 |
| 09 | 09.12 Concurrent connection protection | IMPLEMENTED | `FOR UPDATE` + tests | TESTED | — | NO | P0 |
| 09 | 09.13 Authorization | IMPLEMENTED | authz checks | TESTED | — | NO | P0 |
| 09 | 09.14 Couple isolation | IMPLEMENTED | cross-user denied | TESTED | — | NO | P0 |
| 10 | 10.1 Send | IMPLEMENTED | `POST /v1/messages` | TESTED | — | NO | P0 |
| 10 | 10.2 Receive / sync | IMPLEMENTED | sync endpoints | TESTED | — | NO | P0 |
| 10 | 10.3 Client encryption | IMPLEMENTED | web keystore protocol | TESTED | Mobile chat | COND | P0 |
| 10 | 10.4 Ciphertext persistence | IMPLEMENTED | BYTEA | TESTED | — | NO | P0 |
| 10 | 10.5 Delivery status | IMPLEMENTED | delivery/ack APIs | PARTIALLY TESTED | — | NO | P1 |
| 10 | 10.6 Read status | IMPLEMENTED | status=read | PARTIALLY TESTED | — | NO | P1 |
| 10 | 10.7 Replies | NOT IMPLEMENTED | no reply_to API model | NOT TESTED | Schema+UX | NO | P2 |
| 10 | 10.8 Editing | NOT IMPLEMENTED | no edit route | NOT TESTED | — | NO | P2 |
| 10 | 10.9 Deletion | PARTIAL | `deleted_at` read path; no user delete API found | NOT TESTED | Soft-delete API | NO | P2 |
| 10 | 10.10 Reactions | PARTIAL | message_type=reaction; no UI | PARTIALLY TESTED | UI | NO | P2 |
| 10 | 10.11 Attachments | IMPLEMENTED | media link | TESTED | — | NO | P1 |
| 10 | 10.12 Retry | PARTIAL | idempotency; offline enqueue | PARTIALLY TESTED | Flush broken | YES | P0 |
| 10 | 10.13 Deduplication | IMPLEMENTED | message_idempotency | PARTIALLY TESTED | — | NO | P1 |
| 10 | 10.14 Ordering | PARTIAL | cursor/time | PARTIALLY TESTED | — | NO | P2 |
| 10 | 10.15 Message IDs | IMPLEMENTED | client UUID | PARTIALLY TESTED | — | NO | P1 |
| 10 | 10.16 Server plaintext exposure | IMPLEMENTED (denied) | sentinels | TESTED | — | NO | P0 |
| 10 | 10.17 Logs plaintext exposure | IMPLEMENTED (denied) | pino redact + tests | TESTED | — | NO | P0 |
| 11 | 11.1 Initial sync | IMPLEMENTED | sync routes | TESTED | — | NO | P1 |
| 11 | 11.2 Incremental sync | IMPLEMENTED | cursors | TESTED | — | NO | P1 |
| 11 | 11.3 Cursor | IMPLEMENTED | opaque + legacy | TESTED | Drop legacy | NO | P2 |
| 11 | 11.4 Pagination | IMPLEMENTED | limit clamp | TESTED | — | NO | P1 |
| 11 | 11.5 Offline queue | PARTIAL | IDB enqueue | NOT TESTED | Flush | YES | P0 |
| 11 | 11.6 Offline flush/retry | IMPLEMENTED | `outbox-controller` + chat lifecycle | PARTIALLY TESTED | Browser E2E | NO | P0 |
| 11 | 11.7 Deduplication | IMPLEMENTED | server idempotency | PARTIALLY TESTED | — | NO | P1 |
| 11 | 11.8 Ordering | PARTIAL | server order | PARTIALLY TESTED | — | NO | P2 |
| 11 | 11.9 Conflict handling | PARTIAL | last-write via idemp | NOT TESTED | Spec | NO | P2 |
| 11 | 11.10 Multi-device sync | PARTIAL | device cursors | PARTIALLY TESTED | — | NO | P1 |
| 11 | 11.11 Deleted message sync | PARTIAL | deleted flag in mapping | NOT TESTED | — | NO | P2 |
| 11 | 11.12 Reconnect handling | BROKEN | no flush on online | NOT TESTED | Wire | YES | P0 |
| 12 | 12.1 Upload | IMPLEMENTED | upload-session + content | TESTED | — | NO | P0 |
| 12 | 12.2 Client-side encryption | IMPLEMENTED | `encryptMedia` | TESTED | — | NO | P0 |
| 12 | 12.3 Object storage | PARTIAL | S3 client + local mode | PARTIALLY TESTED | OCI bucket | COND | P1 |
| 12 | 12.4 Download | IMPLEMENTED | authorized get | TESTED | — | NO | P0 |
| 12 | 12.5 Signed URLs | IMPLEMENTED | createUpload/DownloadUrl | PARTIALLY TESTED | — | NO | P1 |
| 12 | 12.6 MIME validation | PARTIAL | kind limits | PARTIALLY TESTED | Deep sniff | NO | P2 |
| 12 | 12.7 File-size limits | IMPLEMENTED | env caps | PARTIALLY TESTED | — | NO | P1 |
| 12 | 12.8 Filename sanitization | PARTIAL | opaque keys | NOT TESTED | — | NO | P2 |
| 12 | 12.9 Thumbnail generation | NOT IMPLEMENTED | kind exists; no generator | NOT TESTED | — | NO | P3 |
| 12 | 12.10 Metadata | IMPLEMENTED | media_objects | TESTED | — | NO | P2 |
| 12 | 12.11 Deletion | IMPLEMENTED | delete + GC | PARTIALLY TESTED | — | NO | P1 |
| 12 | 12.12 Expiry | PARTIAL | snaps/stale uploads | PARTIALLY TESTED | — | NO | P2 |
| 12 | 12.13 Temporary files | PARTIAL | local FS mode | NOT TESTED | — | NO | P2 |
| 12 | 12.14 Plaintext server exposure | IMPLEMENTED (denied) | sentinel | TESTED | — | NO | P0 |
| 12 | 12.15 CDN/security config | NOT VERIFIED | OCI MEDIA_STORAGE=local | NOT TESTED | Private bucket | YES | P1 |
| 13 | 13.1 Recording | PARTIAL | MediaRecorder 2.5s demo | NOT TESTED | Hold-to-record | NO | P2 |
| 13 | 13.2 Local storage | PARTIAL | browser blob | NOT TESTED | — | NO | P2 |
| 13 | 13.3 Encryption | IMPLEMENTED | media encrypt path | PARTIALLY TESTED | — | NO | P1 |
| 13 | 13.4 Upload | IMPLEMENTED | voice_note kind | TESTED | — | NO | P1 |
| 13 | 13.5 Playback | NOT IMPLEMENTED | no player UI | NOT TESTED | — | NO | P2 |
| 13 | 13.6 Duration limits | IMPLEMENTED | 180s server | PARTIALLY TESTED | — | NO | P2 |
| 13 | 13.7 Waveform | NOT IMPLEMENTED | — | NOT TESTED | — | NO | P3 |
| 13 | 13.8 Cancellation | PARTIAL | stream stop | NOT TESTED | — | NO | P3 |
| 13 | 13.9 Retry | PARTIAL | same media retry | NOT TESTED | — | NO | P3 |
| 13 | 13.10 Deletion | PARTIAL | media delete | PARTIALLY TESTED | — | NO | P2 |
| 13 | 13.11 Temp cleanup | PARTIAL | worker stale | NOT TESTED | — | NO | P2 |
| 14 | 14.1 Sticker catalog | IMPLEMENTED | packs API + seed | TESTED | — | NO | P2 |
| 14 | 14.2 Sticker retrieval | IMPLEMENTED | pack by id | TESTED | — | NO | P2 |
| 14 | 14.3 Custom stickers | NOT IMPLEMENTED | builtin only | NOT TESTED | — | NO | P3 |
| 14 | 14.4 Sticker validation | PARTIAL | seeded assets | PARTIALLY TESTED | Upload validation | NO | P3 |
| 14 | 14.5 Image validation | PARTIAL | media kinds | PARTIALLY TESTED | — | NO | P2 |
| 14 | 14.6 SVG security | NOT APPLICABLE / PARTIAL | no custom SVG upload path evidenced | NOT TESTED | Keep blocked | NO | P2 |
| 14 | 14.7 Reactions | PARTIAL | type+API; no UI | PARTIALLY TESTED | UI | NO | P2 |
| 14 | 14.8 Reaction deletion | NOT IMPLEMENTED | — | NOT TESTED | — | NO | P3 |
| 14 | 14.9 Authorization | IMPLEMENTED | couple-scoped messages | TESTED | — | NO | P1 |
| 15 | 15.1 Snap creation | IMPLEMENTED | snaps service | TESTED | — | NO | P1 |
| 15 | 15.2 Encryption | IMPLEMENTED | media ciphertext | TESTED | — | NO | P0 |
| 15 | 15.3 Upload | IMPLEMENTED | media+snap link | TESTED | — | NO | P1 |
| 15 | 15.4 Recipient access | IMPLEMENTED | partner authz | TESTED | — | NO | P0 |
| 15 | 15.5 Single-open | IMPLEMENTED | view_once | TESTED | — | NO | P1 |
| 15 | 15.6 Atomic open | IMPLEMENTED | FOR UPDATE open | TESTED | — | NO | P0 |
| 15 | 15.7 Expiration | IMPLEMENTED | worker expire | PARTIALLY TESTED | — | NO | P1 |
| 15 | 15.8 Deletion | IMPLEMENTED | delete route | PARTIALLY TESTED | — | NO | P2 |
| 15 | 15.9 Replay protection | IMPLEMENTED | open once | TESTED | — | NO | P0 |
| 15 | 15.10 Concurrent-open protection | IMPLEMENTED | race test | TESTED | — | NO | P0 |
| 15 | 15.11 Notification | PARTIAL | outbox generic | PARTIALLY TESTED | Provider | YES | P1 |
| 15 | 15.12 Screenshot limitations | DEFERRED | platform limit documented | NOT TESTED | Honesty UX | NO | P3 |
| 16 | 16.1 URL detection | IMPLEMENTED | shared links | TESTED | — | NO | P2 |
| 16 | 16.2 URL validation | IMPLEMENTED | scheme/host rules | TESTED | — | NO | P0 |
| 16 | 16.3 Instagram | IMPLEMENTED | provider detect | TESTED | — | NO | P3 |
| 16 | 16.4 Threads | IMPLEMENTED | provider detect | TESTED | — | NO | P3 |
| 16 | 16.5 X | IMPLEMENTED | provider detect | TESTED | — | NO | P3 |
| 16 | 16.6 Preview | PARTIAL | local_only card | TESTED | OG fetch N/A | NO | P2 |
| 16 | 16.7 Metadata | PARTIAL | display domain | TESTED | — | NO | P3 |
| 16 | 16.8 SSRF protection | IMPLEMENTED | no remote fetch | TESTED | — | NO | P0 |
| 16 | 16.9 Redirect protection | PARTIAL | no fetch ⇒ N/A largely | PARTIALLY TESTED | If OG added | NO | P2 |
| 16 | 16.10 Private-IP blocking | IMPLEMENTED | `isPrivateOrReservedIpv4` | TESTED | — | NO | P0 |
| 16 | 16.11 DNS rebinding protection | NOT APPLICABLE | no server fetch | NOT TESTED | Required if fetch | NO | P2 |
| 16 | 16.12 Client-only fallback | IMPLEMENTED | SafeLinkCard | NOT TESTED | — | NO | P2 |
| 17 | 17.1 Online | IMPLEMENTED | Redis presence | TESTED | — | NO | P1 |
| 17 | 17.2 Offline | IMPLEMENTED | TTL expiry | PARTIALLY TESTED | — | NO | P1 |
| 17 | 17.3 Last seen | PARTIAL | aggregate online/offline; no durable last_seen product | NOT TESTED | Privacy design | NO | P2 |
| 17 | 17.4 Typing | IMPLEMENTED | Redis + WS | TESTED | — | NO | P1 |
| 17 | 17.5 Heartbeat | IMPLEMENTED | presence POST + WS ping | PARTIALLY TESTED | — | NO | P2 |
| 17 | 17.6 Expiration | IMPLEMENTED | TTL 90s/6s | PARTIALLY TESTED | — | NO | P2 |
| 17 | 17.7 WebSocket state | IMPLEMENTED | hub | TESTED | — | NO | P1 |
| 17 | 17.8 Redis state | IMPLEMENTED | keys | PARTIALLY TESTED | Replace KEYS | NO | P2 |
| 17 | 17.9 Privacy | IMPLEMENTED | typing_indicators setting + blocks | PARTIALLY TESTED | — | NO | P1 |
| 17 | 17.10 Persistence | IMPLEMENTED (ephemeral) | Redis only | NOT TESTED | — | NO | P2 |
| 18 | 18.1 FCM adapter | NOT IMPLEMENTED | label only + outbox | NOT TESTED | SDK | YES | P1 |
| 18 | 18.2 APNs adapter | NOT IMPLEMENTED | — | NOT TESTED | SDK | YES | P1 |
| 18 | 18.3 Web Push adapter | NOT IMPLEMENTED | — | NOT TESTED | VAPID | YES | P1 |
| 18 | 18.4 Token registration | IMPLEMENTED | notifications routes | TESTED | — | NO | P1 |
| 18 | 18.5 Token rotation | PARTIAL | re-register | NOT TESTED | — | NO | P2 |
| 18 | 18.6 Token revocation | IMPLEMENTED | delete routes | TESTED | — | NO | P1 |
| 18 | 18.7 Message notification | PARTIAL | outbox enqueue | TESTED | Delivery | YES | P1 |
| 18 | 18.8 Call notification | PARTIAL | outbox | PARTIALLY TESTED | Delivery | YES | P1 |
| 18 | 18.9 Snap notification | PARTIAL | outbox | PARTIALLY TESTED | Delivery | YES | P1 |
| 18 | 18.10 Deep links | PARTIAL | allowlist shared | TESTED | Push payload deep links | NO | P2 |
| 18 | 18.11 Privacy (no plaintext) | IMPLEMENTED | sentinel tests | TESTED | — | NO | P0 |
| 18 | 18.12 Retry | PARTIAL | outbox drain loop | PARTIALLY TESTED | Provider retry | NO | P2 |
| 18 | 18.13 Dead-letter | PARTIAL | trim/sink | PARTIALLY TESTED | DLQ policy | NO | P2 |
| 18 | 18.14 Android prod config | NOT IMPLEMENTED | env unused | NOT TESTED | FCM project | YES | P1 |
| 18 | 18.15 iOS prod config | NOT IMPLEMENTED | — | NOT TESTED | APNs keys | YES | P1 |
| 19 | 19.1 WebRTC client | NOT IMPLEMENTED | no `RTCPeerConnection` | NOT TESTED | Client | YES | P1 |
| 19 | 19.2 Signaling API | IMPLEMENTED | calls routes | TESTED | — | NO | P1 |
| 19 | 19.3 SDP offer | IMPLEMENTED (API) | offer route | PARTIALLY TESTED | Client use | YES | P1 |
| 19 | 19.4 SDP answer | IMPLEMENTED (API) | answer route | PARTIALLY TESTED | Client | YES | P1 |
| 19 | 19.5 ICE relay API | IMPLEMENTED (API) | ice route | PARTIALLY TESTED | Client | YES | P1 |
| 19 | 19.6 STUN | PARTIAL | env STUN_URLS + compose | NOT TESTED | Prod | NO | P2 |
| 19 | 19.7 TURN service | PARTIAL | local coturn; not in compose.oci | NOT TESTED | Prod TURN | COND | P1 |
| 19 | 19.8 TURN credentials | IMPLEMENTED | `getTurnCredentials` | TESTED | HMAC-only prefer | NO | P1 |
| 19 | 19.9 DTLS | NOT VERIFIED | browser WebRTC when built | NOT TESTED | Client | YES | P1 |
| 19 | 19.10 SRTP | NOT VERIFIED | same | NOT TESTED | Client | YES | P1 |
| 19 | 19.11 Audio media | NOT IMPLEMENTED | getUserMedia only for notes | NOT TESTED | Peer audio | YES | P1 |
| 19 | 19.12 Video media | NOT IMPLEMENTED | — | NOT TESTED | — | YES | P1 |
| 19 | 19.13 Mute | NOT IMPLEMENTED | — | NOT TESTED | — | NO | P2 |
| 19 | 19.14 Camera toggle | NOT IMPLEMENTED | — | NOT TESTED | — | NO | P2 |
| 19 | 19.15 Permissions | PARTIAL | browser prompts for notes | NOT TESTED | Call UX | NO | P2 |
| 19 | 19.16 Call state machine | PARTIAL | server call records + expire | PARTIALLY TESTED | Client UI | YES | P1 |
| 19 | 19.17 Reconnect | NOT IMPLEMENTED | — | NOT TESTED | ICE restart | NO | P2 |
| 19 | 19.18 Network switching | NOT IMPLEMENTED | — | NOT TESTED | — | NO | P3 |
| 19 | 19.19 Background | NOT IMPLEMENTED | — | NOT TESTED | — | NO | P2 |
| 19 | 19.20 Call notifications | PARTIAL | outbox | NOT TESTED | Providers | YES | P1 |
| 19 | 19.21 Web client | NOT IMPLEMENTED | createCall only | NOT TESTED | RTC | YES | P1 |
| 19 | 19.22 Android client | NOT IMPLEMENTED | stub | NOT TESTED | — | YES | P1 |
| 19 | 19.23 iOS client | NOT IMPLEMENTED | — | NOT TESTED | — | YES | P1 |
| 19 | 19.24 Production TURN | NOT VERIFIED | not on OCI compose | NOT TESTED | Deploy | COND | P1 |
| 20 | 20.1 App lock | PARTIAL | PrivacyShield + settings | PARTIALLY TESTED | Fail-closed | NO | P1 |
| 20 | 20.2 PIN | PARTIAL | hashed PIN web/mobile | NOT TESTED | Strength UX | NO | P1 |
| 20 | 20.3 Biometrics | DEFERRED / PARTIAL | flag + opportunistic WebAuthn; no LocalAuthentication | NOT TESTED | Native | NO | P1 |
| 20 | 20.4 Secure storage | PARTIAL | SecureStore / IDB | NOT TESTED | Wrap | NO | P1 |
| 20 | 20.5 Background blur | IMPLEMENTED | PrivacyShield | NOT TESTED | — | NO | P2 |
| 20 | 20.6 Screenshot protection | NOT IMPLEMENTED | FLAG_SECURE deferred | NOT TESTED | Native | NO | P1 |
| 20 | 20.7 Notification privacy | PARTIAL | prefs + outbox no plaintext | TESTED | Provider payload | NO | P1 |
| 20 | 20.8 Clipboard | NOT IMPLEMENTED | no clipboard scrub | NOT TESTED | — | NO | P3 |
| 20 | 20.9 Lock timeout | PARTIAL | session/cfg | NOT TESTED | — | NO | P2 |
| 20 | 20.10 Failed-attempt handling | NOT IMPLEMENTED | — | NOT TESTED | — | NO | P2 |
| 20 | 20.11 Android behavior | PARTIAL | privacy-lock lib | NOT TESTED | FLAG_SECURE | NO | P1 |
| 20 | 20.12 iOS behavior | PARTIAL | SecureStore | NOT TESTED | Snapshot protect | NO | P1 |
| 20 | 20.13 Web limitations | IMPLEMENTED (documented) | cannot block OS screenshots | NOT TESTED | — | NO | P2 |

\*Email blockers apply when `REQUIRE_EMAIL_VERIFICATION=true`.  
†Crypto Gate 1 blockers apply under strict CRYPTOGRAPHY_SPEC; risk-accept possible for X3DH-v1 ship.

---

### Modules 21–33 (feature matrix continued)

| Module | Feature | Status | Evidence | Tests | Missing | Blocker | Priority |
| ------ | ------- | ------ | -------- | ----- | ------- | ------- | -------- |
| 21 | CSP | IMPLEMENTED | `next.config.ts` | NOT TESTED | Nonces | NO | P1 |
| 21 | HSTS | IMPLEMENTED | prod next config | NOT TESTED | Live verify | NO | P1 |
| 21 | XSS surface | IMPLEMENTED | no dang.HTML | NOT TESTED | — | NO | P1 |
| 21 | CSRF model | PARTIAL | Bearer/sessionStorage | PARTIALLY TESTED | HttpOnly cookies | NO | P1 |
| 21 | CORS | IMPLEMENTED | config + main | TESTED | — | NO | P0 |
| 21 | Clickjacking | IMPLEMENTED | XFO DENY | NOT TESTED | — | NO | P2 |
| 21 | Service worker | NOT IMPLEMENTED | — | NOT TESTED | — | NO | P3 |
| 21 | Token storage | PARTIAL | sessionStorage | NOT TESTED | Cookie strategy | NO | P1 |
| 22 | SecureStore | IMPLEMENTED | mobile secure-storage | NOT TESTED | — | NO | P0 |
| 22 | Cleartext traffic off | IMPLEMENTED | app.json | NOT TESTED | — | NO | P0 |
| 22 | Backup disabled | IMPLEMENTED | allowBackup false | NOT TESTED | — | NO | P1 |
| 22 | Release signing | PARTIAL | build script + .signing | NOT TESTED | CI secrets | COND | P1 |
| 22 | Cert pinning | DEFERRED | absent | NOT TESTED | — | NO | P2 |
| 22 | FLAG_SECURE | NOT IMPLEMENTED | comment in _layout | NOT TESTED | Native | NO | P1 |
| 22 | Deep links | IMPLEMENTED | shared allowlist | TESTED | — | NO | P0 |
| 23 | Web outbox enqueue | IMPLEMENTED | offline-queue | NOT TESTED | — | NO | P1 |
| 23 | Web outbox flush | IMPLEMENTED | online/visibility/startup/WS | PARTIALLY TESTED | — | NO | P0 |
| 23 | Logout wipe | IMPLEMENTED | session.ts | NOT TESTED | — | NO | P1 |
| 23 | Mobile offline | IMPLEMENTED | outbox + NetInfo/AppState flush | PARTIALLY TESTED | Device E2E | NO | P1 |
| 24 | Block/unblock | IMPLEMENTED | blocks module | TESTED | — | NO | P0 |
| 24 | Report | IMPLEMENTED | reports module | TESTED | — | NO | P0 |
| 24 | Enforcement matrix | IMPLEMENTED | messages/calls/presence | TESTED | — | NO | P0 |
| 25 | WS auth | IMPLEMENTED | ws/routes | TESTED | Deprecate query | NO | P0 |
| 25 | Redis fan-out | IMPLEMENTED | ws/hub | NOT TESTED | Multi-instance | NO | P1 |
| 25 | Revoke close | IMPLEMENTED | 4001 | TESTED | — | NO | P0 |
| 25 | Scale 1k–10k | NOT VERIFIED | — | NOT TESTED | Load | YES | P1 |
| 25 | Redis fail-closed | PARTIAL | local fallback | NOT TESTED | Prod policy | NO | P1 |
| 26 | Auth fail-closed | IMPLEMENTED | middleware | TESTED | — | NO | P0 |
| 26 | IDOR suite | IMPLEMENTED | tests | TESTED | — | NO | P0 |
| 26 | Rate limits | IMPLEMENTED | fastify-rate-limit | PARTIALLY TESTED | — | NO | P1 |
| 26 | Body size limit | IMPLEMENTED | main.ts | TESTED | — | NO | P1 |
| 26 | OpenAPI automation | NOT IMPLEMENTED | — | NOT TESTED | — | NO | P3 |
| 27 | Parameterized SQL | IMPLEMENTED | pg `$n` | TESTED | — | NO | P0 |
| 27 | No eval/shell | IMPLEMENTED | grep clean | NOT TESTED | Lint ban | NO | P1 |
| 27 | Redis AUTH/TLS | NOT VERIFIED | compose password; TLS? | NOT TESTED | Ops | YES | P1 |
| 28 | Ciphertext object store | IMPLEMENTED | object-storage | TESTED | — | NO | P0 |
| 28 | Signed URLs | IMPLEMENTED | S3 presign | PARTIALLY TESTED | — | NO | P1 |
| 28 | Public bucket lock | NOT VERIFIED | OCI local media | NOT TESTED | Policy | YES | P1 |
| 29 | Structured logs + redact | IMPLEMENTED | pino | PARTIALLY TESTED | Ship | NO | P1 |
| 29 | Metrics endpoint | IMPLEMENTED | /v1/health/metrics | TESTED | Authz | NO | P2 |
| 29 | OTel | NOT IMPLEMENTED | — | NOT TESTED | — | NO | P2 |
| 29 | Alerts | NOT IMPLEMENTED | docs only | NOT TESTED | Rules | YES | P1 |
| 30 | Snap/media GC | IMPLEMENTED | worker | PARTIALLY TESTED | — | NO | P1 |
| 30 | Deletion jobs | IMPLEMENTED | SKIP LOCKED | PARTIALLY TESTED | — | NO | P0 |
| 30 | Push drain adapters | NOT IMPLEMENTED | dev sink comment | TESTED (sink) | FCM/APNs | YES | P1 |
| 30 | Worker on OCI | DEFERRED | omitted compose.oci | NOT TESTED | Non-micro host | COND | P2 |
| 31 | Unit tests | IMPLEMENTED | packages | TESTED | — | NO | P1 |
| 31 | Integration | IMPLEMENTED | 5 tests | TESTED | — | NO | P1 |
| 31 | Security suite | IMPLEMENTED | 64 tests | TESTED | — | NO | P0 |
| 31 | E2E | NOT IMPLEMENTED | tests/e2e empty | NOT TESTED | Playwright | YES | P1 |
| 31 | Load | NOT IMPLEMENTED | tests/load empty | NOT TESTED | k6 | YES | P1 |
| 32 | Health baseline | IMPLEMENTED | scripts/perf | PARTIALLY TESTED | Auth journey | NO | P2 |
| 32 | Auth/WS load | NOT IMPLEMENTED | auth-journey.mjs missing | NOT TESTED | Harness | YES | P1 |
| 32 | SLO dashboards | NOT IMPLEMENTED | docs targets | NOT TESTED | — | NO | P2 |
| 33 | Gitleaks | IMPLEMENTED | ci.yml | NOT TESTED | — | NO | P0 |
| 33 | Frozen lockfile | IMPLEMENTED | ci.yml | NOT TESTED | — | NO | P1 |
| 33 | pnpm audit hard-fail | PARTIAL | continue-on-error | NOT TESTED | Triage | YES | P1 |
| 33 | SBOM | NOT IMPLEMENTED | — | NOT TESTED | — | NO | P2 |
| 33 | Image CVE scan | NOT IMPLEMENTED | — | NOT TESTED | Trivy | NO | P1 |
| 33 | Cosign | NOT IMPLEMENTED | — | NOT TESTED | — | NO | P2 |
| 33 | Branch protection | NOT VERIFIED | remote | NOT TESTED | Enforce | YES | P1 |

---

### Module 34 — OCI (detailed)

| Feature | Status | Code | Configured | Deployed | Live verified | Missing | Blocker | Priority |
| ------- | ------ | ---- | ---------- | -------- | ------------- | ------- | ------- | -------- |
| 34.1 Terraform provider | NOT IMPLEMENTED | No | No | No | No | TF | YES | P1 |
| 34.2 VCN | NOT IMPLEMENTED | No | No | No | No | TF | YES | P1 |
| 34.3 Public subnet | NOT IMPLEMENTED | No | Manual? | Unknown | NOT VERIFIED | TF | YES | P1 |
| 34.4 Private subnet | NOT IMPLEMENTED | No | No | No | No | TF | YES | P1 |
| 34.5 Security lists | NOT VERIFIED | Docs | Manual claimed | Unknown | Partial port probe | Commit rules | YES | P1 |
| 34.6 NSGs | NOT VERIFIED | — | Manual? | Unknown | NOT VERIFIED | TF | YES | P1 |
| 34.7 IAM policies | NOT IMPLEMENTED | No | No | No | No | Policies | YES | P1 |
| 34.8 Compute | PARTIAL | deploy scripts | VM IP in docs | Appears yes | Health 200 (prior) | IaC | COND | P1 |
| 34.9 Container deployment | PARTIAL | compose.oci | Yes | Yes | Health | Digests | NO | P2 |
| 34.10 Load balancer (OCI) | NOT APPLICABLE | Host Caddy | Caddy | Yes | TLS | OCI LB if multi-host | NO | P2 |
| 34.11 TLS | IMPLEMENTED | Caddyfile | LE | Yes | Prior LE verify | Custom DNS | NO | P2 |
| 34.12 DNS | PARTIAL | nip.io | Yes | Yes | Resolves | Managed DNS | COND | P2 |
| 34.13 Database | PARTIAL | Docker PG | Yes | On-VM | Ready | Managed private DB | YES† | P1 |
| 34.14 Redis | PARTIAL | Docker Redis | password | On-VM | Ready | Managed/TLS | COND | P2 |
| 34.15 Object Storage | NOT IMPLEMENTED | S3 client; OCI uses local | local | Volume | No bucket | OCI OSS | COND | P1 |
| 34.16 Vault | NOT IMPLEMENTED | No | `.env` | Host | No | Vault | YES | P1 |
| 34.17 TURN | PARTIAL | API+local coturn | Not in oci compose | No | Port closed | Deploy | COND | P1 |
| 34.18 Monitoring | PARTIAL | metrics JSON | No OCI Mon | Partial | Metrics | Dashboards | NO | P2 |
| 34.19 Logging | PARTIAL | pino | Host | Partial | NOT VERIFIED | Ship | NO | P2 |
| 34.20 Alerts | NOT IMPLEMENTED | Docs | No | No | No | Alarms | YES | P1 |
| 34.21 Autoscaling | NOT APPLICABLE | Single micro | N/A | N/A | N/A | — | NO | P3 |
| 34.22 Health checks | IMPLEMENTED | /health /ready | Yes | Yes | Yes | — | NO | P1 |
| 34.23 Backup | NOT VERIFIED | Local scripts | No schedule | Local | No | Schedule | YES | P1 |
| 34.24 Restore | NOT VERIFIED | Script | Local | Local | Local only | Prod drill | YES | P1 |
| 34.25 Deploy automation | PARTIAL | deploy-oci.sh | Yes | Yes | Partial | Idempotent digests | NO | P2 |
| 34.26 Rollback | PARTIAL | Docs | Manual | NOT VERIFIED | No | Practiced | COND | P2 |

---

### Module 35 — Backup/DR

| Feature | Status | Local | Production | Evidence | Tests | Blocker | Priority |
| ------- | ------ | ----- | ---------- | -------- | ----- | ------- | -------- |
| 35.1 DB backup | PARTIAL | IMPLEMENTED | NOT VERIFIED | `pg-backup.sh` | artifacts | YES | P1 |
| 35.2 Backup encryption | NOT IMPLEMENTED | checksum only | — | script | — | COND | P1 |
| 35.3 Retention | NOT IMPLEMENTED | ad hoc dumps | — | — | — | NO | P2 |
| 35.4 Scheduling | NOT IMPLEMENTED | manual | — | — | — | YES | P1 |
| 35.5 Monitoring | NOT IMPLEMENTED | — | — | — | — | YES | P1 |
| 35.6 Alerts | NOT IMPLEMENTED | — | — | — | — | YES | P1 |
| 35.7 Object-storage recovery | NOT VERIFIED | MinIO/local | local media | docs | — | COND | P2 |
| 35.8 Config recovery | NOT VERIFIED | git | — | — | — | NO | P2 |
| 35.9 Secret recovery | NOT IMPLEMENTED | — | Vault absent | docs | — | YES | P1 |
| 35.10 DB restore script | IMPLEMENTED | yes | — | restore-verify | local RESTORE_OK | NO | P1 |
| 35.11 Production restore | NOT VERIFIED | — | no | — | — | YES | P1 |
| 35.12 RTO measurement | PARTIAL | ~1s local | unproven | DR doc | local | NO | P2 |
| 35.13 RPO measurement | PARTIAL | last dump | unproven | DR doc | — | COND | P1 |
| 35.14 DR runbook | IMPLEMENTED | docs | — | DISASTER_RECOVERY_RUNBOOK | — | NO | P2 |
| 35.15 DR drill | PARTIAL | 2026-10-01 local | NOT VERIFIED | dumps | restore script | YES | P1 |

---

### Modules 36–42 (condensed feature rows)

| Module | Feature | Status | Evidence | Tests | Missing | Blocker | Priority |
| ------ | ------- | ------ | -------- | ----- | ------- | ------- | -------- |
| 36 | Admin auth | IMPLEMENTED | admin JWT | TESTED | UI | NO | P1 |
| 36 | RBAC | IMPLEMENTED | rbac.ts | TESTED | — | NO | P0 |
| 36 | MFA | NOT IMPLEMENTED | mfa_required column only | NOT TESTED | TOTP/WebAuthn | COND | P1 |
| 36 | Step-up | IMPLEMENTED | password re-auth | TESTED | — | NO | P0 |
| 36 | User management | IMPLEMENTED | suspend/restore | TESTED | — | NO | P1 |
| 36 | Device management | IMPLEMENTED | admin revoke | TESTED | — | NO | P1 |
| 36 | Couple management | PARTIAL | via disconnect/block | PARTIALLY TESTED | Admin couple tools | NO | P3 |
| 36 | Audit logs | PARTIAL | list events | PARTIALLY TESTED | actor_admin_id | NO | P2 |
| 36 | Security events | IMPLEMENTED | admin list | TESTED | — | NO | P1 |
| 36 | Maintenance mode | IMPLEMENTED | gate | TESTED | — | NO | P1 |
| 36 | Feature flags | PARTIAL | CRUD | PARTIALLY TESTED | App consumers | NO | P3 |
| 36 | Admin plaintext access | IMPLEMENTED (denied) | sentinel | TESTED | — | NO | P0 |
| 36 | Admin UI | NOT IMPLEMENTED | API only | NOT TESTED | Console | NO | P2 |
| 37 | Web registration/login | IMPLEMENTED | auth page | PARTIALLY TESTED | E2E | NO | P1 |
| 37 | Web couple connect | IMPLEMENTED | connect+QR | NOT TESTED | E2E | NO | P1 |
| 37 | Web chat | IMPLEMENTED | chat page | PARTIALLY TESTED | E2E | NO | P0 |
| 37 | Web media/voice/snaps | PARTIAL | thin UX | PARTIALLY TESTED | Polish | NO | P2 |
| 37 | Web calls | NOT IMPLEMENTED | signaling only | NOT TESTED | RTC UI | YES | P1 |
| 37 | Web settings/devices/privacy | IMPLEMENTED | pages | NOT TESTED | — | NO | P2 |
| 37 | Mobile auth | PARTIAL | auth.tsx | NOT TESTED | Parity | NO | P1 |
| 37 | Mobile chat | IMPLEMENTED | `app/chat.tsx` Modules 50–52 | PARTIALLY TESTED | Device E2E | NO | P1 |
| 37 | Offline UX | BROKEN | flush unwired | NOT TESTED | Wire | YES | P0 |
| 37 | Errors/empty/loading | PARTIAL | some states | NOT TESTED | Matrix | NO | P2 |
| 37 | Responsive web | PARTIAL | basic layouts | NOT TESTED | Audit | NO | P2 |
| 38 | Semantic HTML / labels | PARTIAL | auth/chat | NOT TESTED | Full | NO | P2 |
| 38 | Keyboard / focus | PARTIAL | skip link | NOT TESTED | Traps | NO | P2 |
| 38 | Live regions | PARTIAL | role=alert/log | NOT TESTED | — | NO | P2 |
| 38 | Reduced motion | IMPLEMENTED | CSS | NOT TESTED | — | NO | P3 |
| 38 | axe CI | NOT IMPLEMENTED | — | NOT TESTED | Gate | NO | P2 |
| 38 | Lighthouse CI | NOT IMPLEMENTED | — | NOT TESTED | — | NO | P3 |
| 38 | Manual SR test | NOT VERIFIED | docs | NOT TESTED | Matrix | NO | P2 |
| 39 | Architecture/setup/API/DB docs | PARTIAL | large specs | NOT TESTED | Sync | NO | P2 |
| 39 | Crypto/threat/security docs | PARTIAL | present | NOT TESTED | Gate 1 clarity | NO | P2 |
| 39 | OCI/DR/admin/IR docs | PARTIAL | present; honest gaps | NOT TESTED | Keep sync | NO | P2 |
| 39 | Vocabulary consistency | PARTIAL | PERFECT* in FINAL | NOT TESTED | Align | NO | P3 |
| 40 | Authn/authz/IDOR/couple/E2EE | IMPLEMENTED | security suite | TESTED | — | NO | P0 |
| 40 | X3DH / sym ratchet | IMPLEMENTED | crypto tests | TESTED | — | NO | P0 |
| 40 | Full DR / DH | BLOCKED | Gate 1 | NOT TESTED | — | YES† | P1 |
| 40 | WebRTC security | NOT VERIFIED | no client | NOT TESTED | Client | YES | P1 |
| 40 | Infra security | BLOCKED | empty TF | NOT TESTED | TF | YES | P1 |
| 40 | Secrets/Vault | NOT IMPLEMENTED | — | NOT TESTED | Vault | YES | P1 |
| 40 | Ext pen-test | NOT VERIFIED | out of scope | NOT TESTED | Engage | COND | P2 |
| 41 | Prod env / isolation | PARTIAL | examples + OCI compose | NOT TESTED | Proof | COND | P1 |
| 41 | Secrets / Vault | NOT IMPLEMENTED | .env | NOT TESTED | Vault | YES | P1 |
| 41 | DB/Redis/Object/TLS/DNS | PARTIAL | compose/Caddy/nip.io | PARTIALLY TESTED | Managed | COND | P1 |
| 41 | OCI networking/IAM/TF | BLOCKED | empty TF | NOT TESTED | TF | YES | P1 |
| 41 | Deploy/rollback | PARTIAL | scripts/docs | NOT TESTED | Drill | COND | P2 |
| 41 | Monitoring/alerts | PARTIAL / NOT IMPLEMENTED | metrics / no alerts | PARTIALLY TESTED | Alerts | YES | P1 |
| 41 | Backups/restore/DR | PARTIAL | local only | PARTIALLY TESTED | Prod | YES | P1 |
| 41 | IR | IMPLEMENTED | runbook | NOT TESTED | Staffing | NO | P2 |
| 41 | Smoke / security regression | IMPLEMENTED | scripts + 64 tests | TESTED | — | NO | P0 |
| 41 | Performance / a11y | PARTIAL / NOT IMPLEMENTED | baseline / no axe | NOT TESTED | Harness | COND | P1 |
| 41 | Email / push / TURN | NOT IMPLEMENTED / PARTIAL | — | PARTIALLY TESTED | Wire | YES | P1 |
| 41 | Mobile signing | PARTIAL | scripts | NOT TESTED | CI secrets | COND | P1 |
| 41 | Production release | NOT VERIFIED | checklist | NOT TESTED | Go-live | YES | P1 |
| 42 | 42-module coverage | IMPLEMENTED | audits | PARTIALLY TESTED | Keep current | NO | P2 |
| 42 | Feature coverage | PARTIAL | this document | NOT TESTED | Maintain | NO | P1 |
| 42 | Trust/E2EE/couple boundaries | IMPLEMENTED | tests | TESTED | — | NO | P0 |
| 42 | Infra/CI/DR slices | PARTIAL | gaps explicit | PARTIALLY TESTED | Close P1 | YES | P1 |

---

## Module-by-Module Breakdown

See matrix above. Highest-impact **BROKEN** items:

1. ~~**11.6 / 11.12 / 23 / 37 Offline flush**~~ — **FIXED (2026-10-02 Modules 43–47):** `outbox-controller` wires flush on online/visibility/startup/WS reconnect; see `docs/MODULE_43_OFFLINE_RELIABILITY.md`.
2. **19 WebRTC product** — signaling without peer connection is not a callable product.

---

## E2EE/Cryptography Audit

| Property | Status | Evidence |
| -------- | ------ | -------- |
| X3DH | **IMPLEMENTED** | `packages/crypto/src/sessions/x3dh.ts` |
| Symmetric ratchet | **IMPLEMENTED** | `ratchetNext`, send/recv chains |
| DH ratchet | **NOT IMPLEMENTED** | no ratchet DH steps |
| Double Ratchet (full) | **BLOCKED** | Gate 1 / no libsignal |
| Forward secrecy | **PARTIAL** | X3DH ephemeral + chain advance; no DH FS |
| Post-compromise security | **NOT IMPLEMENTED** | no DH heal |
| Skipped-key store | **NOT IMPLEMENTED** | skips advance without MK cache |
| Replay protection | **IMPLEMENTED** | usedRecvCounters |
| Session persistence | **IMPLEMENTED** | `IndexedDbSessionStore` (web) / `SecureSessionStore` (mobile); see Module 44 |
| Private keys on server | **DENIED** | public-only schemas + tests |
| Where private keys live | **CLIENT** | web IDB / mobile SecureStore |

---

## Authentication Audit

| Area | Status |
| ---- | ------ |
| Register/login/session/JWT/refresh | IMPLEMENTED |
| OTP confirm | IMPLEMENTED (code path) |
| Email delivery | NOT IMPLEMENTED |
| Password reset (forgot) | NOT IMPLEMENTED |
| Account lockout | NOT IMPLEMENTED |
| Rate limiting | IMPLEMENTED |
| Device binding | IMPLEMENTED |

---

## Couple Isolation Audit

| Check | Status | Tests |
| ----- | ------ | ----- |
| One active partner | IMPLEMENTED | TESTED |
| Concurrent join denial | IMPLEMENTED | TESTED |
| Cross-user IDOR | IMPLEMENTED | TESTED |
| Admin plaintext deny | IMPLEMENTED | TESTED |

---

## API / Storage / Realtime / WebRTC / Web / Mobile

| Area | Status | Notes |
| ---- | ------ | ----- |
| API (~88 routes) | IMPLEMENTED | authz/RL/validation strong |
| Storage ciphertext | IMPLEMENTED | OCI bucket NOT VERIFIED |
| Realtime WS+Redis | PARTIAL | scale NOT VERIFIED; Redis fail-open |
| WebRTC | PARTIAL | server signaling; **client NOT IMPLEMENTED** |
| Web security | PARTIAL | CSP/HSTS yes; Bearer XSS residual |
| Mobile security | PARTIAL | SecureStore yes; FLAG_SECURE/pinning no |

---

## OCI / Vault / Backup / CI/CD / Accessibility / Testing

| Area | Status |
| ---- | ------ |
| OCI | PARTIAL deploy path; Terraform **NOT IMPLEMENTED** |
| Vault | **NOT IMPLEMENTED** |
| Backup/DR | LOCAL PARTIAL; PRODUCTION **NOT VERIFIED** |
| CI/CD | PARTIAL (`pnpm audit` soft-fail; no SBOM/Trivy) |
| Accessibility automation | **NOT IMPLEMENTED** |
| Testing | Security/integ strong; E2E/load **NOT IMPLEMENTED** |

---

## Production Verification Matrix

| Area | App evidence | Production evidence | Status |
| ---- | ------------ | ------------------- | ------ |
| API | Code + 64 tests | Smoke/health (prior) | PARTIAL |
| E2EE | Sentinels | Same code | PARTIAL (DR blocked) |
| OCI | compose/Caddy/scripts | VM path; TF empty | NOT VERIFIED / BLOCKED |
| Vault | — | — | NOT IMPLEMENTED |
| Backups | Local scripts | — | NOT VERIFIED |
| Alerts | — | — | NOT IMPLEMENTED |
| Email | OTP hash | Disabled on OCI | NOT IMPLEMENTED |
| Push | Outbox | No adapters | NOT IMPLEMENTED |
| TURN | API+local | Not on OCI | NOT VERIFIED |
| Performance | Health baseline | — | NOT VERIFIED |
| Accessibility | Code a11y | — | NOT VERIFIED |

---

## Documentation Discrepancies

| Claim | Actual |
| ----- | ------ |
| Module “PERFECT*” | Non-standard; many features still PARTIAL |
| Offline queue “works” | Enqueue yes; **flush BROKEN** |
| Calling “NEEDS_PERFECTION” | Overstates — client WebRTC **NOT IMPLEMENTED** |
| Push env vars in `.env.example` | Unused by adapters |
| Vault in ops docs | No code |
| Terraform directory exists | Empty (0 files) |

---

## Findings by Severity

### P0

| ID | Title | Blocker |
| -- | ----- | ------- |
| FL-P0-01 | Offline outbox flush never wired (`flushOutbox`) | RESOLVED — Module 43 (2026-10-02) |
| FL-P0-02 | (None new beyond prior P0 absence for E2EE breach) | — |

### P1

| ID | Title | Blocker |
| -- | ----- | ------- |
| FL-P1-01 | Terraform/VCN/NSG/IAM empty | YES |
| FL-P1-02 | Vault / secret injection absent | YES |
| FL-P1-03 | Prod backups/alerts/restore NOT VERIFIED | YES |
| FL-P1-04 | Email transport absent | YES* |
| FL-P1-05 | FCM/APNs/WebPush adapters absent | YES (push product) |
| FL-P1-06 | WebRTC client absent | YES (calls product) |
| FL-P1-07 | Full Double Ratchet / session persistence | YES† |
| FL-P1-08 | `pnpm audit` soft-fail + branch protection NOT VERIFIED | COND |
| FL-P1-09 | Mobile chat NOT IMPLEMENTED | YES (mobile product) |
| FL-P1-10 | Admin MFA NOT IMPLEMENTED | COND |
| FL-P1-11 | E2E/load suites empty | COND |
| FL-P1-12 | Public bucket / Redis AUTH ops NOT VERIFIED | YES |

### P2 / P3

Avatar write, password reset, reactions UI, voice playback, axe CI, SBOM, CSP nonces, KEYS→SET, actor_admin_id, thumbnail gen, clipboard scrub, etc. (see matrix).

---

## Production Blockers

1. Terraform / private networking / IAM evidence  
2. Vault (or approved secret manager) binding + rotation  
3. Production backups + alerts + restore drill  
4. Email provider if verification required  
5. Push adapters for real notifications  
6. WebRTC client for real calls  
7. Offline flush fix (data-loss UX)  
8. Mobile chat product path  
9. Dependency audit hard-fail + branch protection  
10. Storage/Redis production hardening evidence  

---

## Dependency Graph

```text
Terraform → VCN/NSG/IAM → Private DB/Redis → Vault → App deploy → Monitoring/Alerts
                                                              ↓
                                                         Backups → Restore drill

Crypto identity → X3DH → Symmetric ratchet → [Gate1] DH Double Ratchet → FS/PCS

Push outbox → FCM/APNs/WebPush adapters → Message/Call/Snap notify verification

Signaling + TURN creds → RTCPeerConnection client → DTLS-SRTP media → Call UX

Offline enqueue → flushOutbox wiring → reconnect sync → multi-device reliability
```

---

## Recommended Implementation Order

### Phase A — Production blockers
1. Terraform + NSG/IAM evidence  
2. Vault inject/rotate  
3. Managed backups + alerts + restore drill  
4. Email provider or formal risk-accept  

### Phase B — Security completion
5. Wire `flushOutbox` + durable session store  
6. Gate 1 Double Ratchet (libsignal)  
7. Admin MFA  
8. Redis AUTH/TLS + private buckets  
9. Audit hard-fail + branch protection  

### Phase C — Reliability
10. Auth/WS load harness  
11. Multi-instance Redis fan-out verify  
12. OTel/alerts dashboards  

### Phase D — Feature completion
13. FCM/APNs/WebPush  
14. WebRTC client + prod TURN  
15. ~~Mobile chat/connect/offline~~ — Modules 48–52 (2026-10-02); device E2E remaining  
15b. ~~Mobile stickers/snaps/push/lock/shield~~ — Modules 53–57 (2026-10-02); FCM/APNs + device E2E remaining  
15c. ~~Devices / web auth-connect-chat~~ — Modules 58–62 (2026-10-02); browser/device E2E + pinning remaining  
15d. ~~Media/privacy/realtime/push/WebRTC~~ — Modules 63–67 (2026-10-02); live push/call E2E + mobile WebRTC remaining  
16. Password reset; avatar; voice playback polish  

### Phase E — Hardening
17. axe/Lighthouse CI; CSP nonces; SBOM/Trivy; ESLint; KEYS removal  

---

## Final Status

```text
APPLICATION FEATURES: PASS WITH CONDITIONS
SECURITY FEATURES: PASS WITH CONDITIONS
CRYPTO (full DR): BLOCKED
INFRASTRUCTURE: NOT VERIFIED / PARTIAL (Terraform NOT IMPLEMENTED)
OPERATIONS: NOT VERIFIED
PRODUCTION: PASS WITH CONDITIONS
```

Do not claim unqualified production readiness. Do not claim Double Ratchet, push delivery, WebRTC media, Vault, or Terraform from documentation alone.
