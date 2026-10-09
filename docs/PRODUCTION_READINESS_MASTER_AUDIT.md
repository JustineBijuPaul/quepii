# Quepii production readiness master audit

**Date:** 2026-10-08  
**Branch:** `dev`  
**Commit:** `35930c046beb0f33b54b6788fa3e2bcc9bdbf0d6`  
**Working tree:** clean (`git status --short` empty)  
**Scope:** read-only. No application code, infrastructure, tests, or deploys were changed for this audit.

Evidence order used: current source, tests run in this session, compose and Terraform files, CI workflows, then older docs only when they match the code.

## Executive summary

Quepii is a working two-person encrypted messenger on one Always Free VM: web and an Android APK, Postgres and Redis in Docker, media on a local volume, Caddy in front. Messages use X3DH plus a symmetric ratchet (`packages/crypto/src/sessions/x3dh.ts`). Full Double Ratchet is explicitly blocked. Push adapters exist, but the live compose file does not run the worker and provider keys are not configured. Terraform modules exist and default to creating nothing.

1. **Today:** Stage 4, production hardening started, not a production candidate.
2. **Controlled beta:** READY WITH CONDITIONS for a few trusted people who accept no phone push, no verified calls, no iOS, and a single server with unproven restore.
3. **Public beta:** NOT READY.
4. **Full production:** NOT READY.
5. **Blockers:** secrets on the host, no proven backup restore, no push worker, TURN/calls unverified, Double Ratchet not implemented, iOS not installed, no monitoring beyond health checks.
6. **Work:** modules 02, 30, 34–35, 66, 68, 70, 76–83, 97–99, plus a written crypto risk acceptance if v1 stays.
7. **Already usable:** auth, couple connect, encrypted text, local media encrypt, snaps open-once on the server, web session cookie, Android APK builds.
8. **Defer:** visual polish, command palette, screenshot claims, load-test tuning, analytics.
9. **Before strangers use it:** restore drill, worker or an honest “no push” limit, Vault or equivalent, monitoring, and a fresh couple-isolation test run.
10. **Order:** accept or replace the crypto protocol, then backups and secrets, then the push worker, then TURN, then iOS and regression.

## Repository baseline

| Item | Evidence |
| --- | --- |
| Package manager | pnpm 10.26.2, Node ≥ 22 (`package.json`) |
| Workspace | `apps/*`, `packages/*`, `tests/*` |
| Apps | `apps/api`, `apps/web`, `apps/mobile`, `apps/worker` |
| Live topology | `docker-compose.oci.yml`: postgres, redis, api, web. No worker |
| Media | `MEDIA_STORAGE: local`, volume `quepii_media_data` |
| Edge | Host Caddy, API/web bound to `127.0.0.1` |
| CI | `.github/workflows/ci.yml`, `release.yml`, `android-release.yml` |
| Tests this session | `@quepii/crypto` 24/24 pass; worker push/job-policy 8/8 pass |
| Not run this session | API security suite, E2E, load, restore drill, browser matrix, iOS |

## Readiness score

Scores are judgments from the evidence above, not coverage percentages.

| Area | Weight | Score | Weighted |
| --- | ---: | ---: | ---: |
| Security and E2EE | 20% | 58 | 11.6 |
| Core functionality | 15% | 68 | 10.2 |
| Reliability and data integrity | 15% | 48 | 7.2 |
| Infrastructure and OCI | 15% | 38 | 5.7 |
| Backup and disaster recovery | 10% | 22 | 2.2 |
| Observability and operations | 10% | 28 | 2.8 |
| Testing and QA | 5% | 40 | 2.0 |
| Web and mobile builds | 5% | 55 | 2.8 |
| CI/CD and release | 3% | 45 | 1.4 |
| Accessibility and performance | 2% | 20 | 0.4 |
| **Full production** | | | **46%** |

Controlled beta uses the same core and ignores HA, Vault, and provider delivery: **64%**. Public beta sits between them: **41%**, because push, restore, and monitoring are user-visible.

A higher percent would not clear the P1 list.

## Current stage

**STAGE 4 — PRODUCTION HARDENING.**

The product runs for real accounts on a public hostname. Hardening items (Vault, managed data services, backups proven by restore, push providers, TURN, Double Ratchet, iOS) are not done. It is not Stage 5.

## 01–100 module matrix

Completion is a band, not a file count. Importance is for a public launch. “Beta blocker” means controlled beta.

| Module | Name | Status | Completion | Importance | Severity | Prod blocker | Beta blocker | Missing work | Dependencies |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | Foundation | IMPLEMENTED | 91–99% | HIGH | P3 | No | No | Keep lockfile discipline | — |
| 02 | Configuration | PARTIAL | 51–75% | CRITICAL | P1 | Yes | No | Host `.env`, no Vault injection | 79 |
| 03 | Database integrity | PARTIAL | 76–90% | CRITICAL | P1 | Yes | No | Migrations exist; restore unproven | 35, 81 |
| 04 | Authentication | IMPLEMENTED | 76–90% | CRITICAL | P2 | No | No | Email verification off on OCI | 02 |
| 05 | Account and profile | PARTIAL | 51–75% | HIGH | P2 | No | No | Avatar is ciphertext; live edit not retested | 73 |
| 06 | Device management | PARTIAL | 76–90% | CRITICAL | P1 | No | No | Revoke path exists; live revoke not retested | 04 |
| 07 | Cryptographic identity | IMPLEMENTED | 76–90% | CRITICAL | P2 | No | No | X25519/Ed25519 via Noble | 70 |
| 08 | E2EE sessions | PARTIAL | 51–75% | CRITICAL | P1 | Yes | No | Symmetric ratchet only | 07, 70 |
| 09 | Couple connection | IMPLEMENTED | 76–90% | CRITICAL | P2 | No | No | Invite, approve, QR used in product | 04 |
| 10 | Messaging | PARTIAL | 76–90% | CRITICAL | P1 | No | No | Works; historical undecryptable rows exist | 08, 43 |
| 11 | Message sync | PARTIAL | 51–75% | CRITICAL | P1 | No | No | Cursor sync exists; crash gaps | 45 |
| 12 | Media transfer | PARTIAL | 51–75% | HIGH | P1 | Yes | No | Local disk, not private object storage | 80 |
| 13 | Voice notes | PARTIAL | 51–75% | HIGH | P2 | No | No | Encrypt-then-upload; live mic exchange not verified | 12 |
| 14 | Stickers and reactions | PARTIAL | 51–75% | MEDIUM | P3 | No | No | Catalog and send path exist | 10 |
| 15 | Snaps | PARTIAL | 51–75% | HIGH | P2 | No | No | Server one-open; live snap not sent | 12 |
| 16 | Link sharing | PARTIAL | 26–50% | MEDIUM | P3 | No | No | Local cards, no server fetch | 10 |
| 17 | Presence and typing | PARTIAL | 51–75% | MEDIUM | P3 | No | No | Ephemeral WS events | 25 |
| 18 | Notifications | PARTIAL | 26–50% | HIGH | P1 | Yes | No | Generic payloads; no live provider | 66 |
| 19 | Calling | PARTIAL | 26–50% | HIGH | P1 | Yes | No | Signaling code; media not verified | 67, 68 |
| 20 | Privacy and app lock | PARTIAL | 51–75% | HIGH | P2 | No | No | Web PIN/WebAuthn; not a substitute for revoke | 56 |
| 21 | Web security | PARTIAL | 51–75% | HIGH | P2 | No | No | CSP, HttpOnly refresh; XSS still reaches subtle crypto | 60 |
| 22 | Mobile security | PARTIAL | 51–75% | HIGH | P2 | No | No | SecureStore; FLAG_SECURE only while snap is open | 59 |
| 23 | Local storage and offline | PARTIAL | 51–75% | HIGH | P1 | No | No | IndexedDB and SecureStore queues | 43 |
| 24 | Blocking and reporting | NOT VERIFIED | 1–25% | MEDIUM | P2 | No | No | Not re-read as a complete product flow | 09 |
| 25 | Realtime | PARTIAL | 51–75% | CRITICAL | P1 | No | No | WS hub; reconnect exists | 65 |
| 26 | API security | PARTIAL | 51–75% | CRITICAL | P1 | No | No | Tests exist; not re-run today | 40 |
| 27 | Backend security | PARTIAL | 51–75% | CRITICAL | P1 | No | No | Authz in services; single VM | 34 |
| 28 | Storage security | PARTIAL | 26–50% | CRITICAL | P1 | Yes | No | Ciphertext on local volume, not a private bucket | 80 |
| 29 | Observability | PARTIAL | 26–50% | HIGH | P1 | Yes | No | Structured logs; no alert stack on the VM | 83 |
| 30 | Background jobs | PARTIAL | 26–50% | HIGH | P1 | Yes | No | Worker code; not in OCI compose | 66, 81 |
| 31 | Testing and quality | PARTIAL | 51–75% | HIGH | P1 | No | No | Unit tests pass; security suite not run | 86 |
| 32 | Performance | NOT VERIFIED | 1–25% | MEDIUM | P2 | No | No | Scripts exist; no numbers this audit | 87–89 |
| 33 | CI/CD | PARTIAL | 51–75% | HIGH | P1 | Yes | No | Workflows exist; branch protection unknown | 84, 85 |
| 34 | Infrastructure and OCI | PARTIAL | 26–50% | CRITICAL | P1 | Yes | No | One VM + compose | 76–78 |
| 35 | Backup and DR | NOT VERIFIED | 1–25% | CRITICAL | P1 | Yes | No | Scripts only | 81, 82 |
| 36 | Administration | PARTIAL | 26–50% | HIGH | P2 | No | No | Bootstrap admin; MFA not shown | 79 |
| 37 | UX completion | PARTIAL | 51–75% | MEDIUM | P2 | No | No | Web shell and light theme; phone UI older | 90–92 |
| 38 | Accessibility | PARTIAL | 26–50% | MEDIUM | P2 | No | No | Labels exist; axe/screen readers not run | 96 |
| 39 | Documentation | PARTIAL | 51–75% | MEDIUM | P3 | No | No | Many reports; some ahead of deploy | — |
| 40 | Security validation | NOT VERIFIED | 26–50% | CRITICAL | P1 | Yes | No | Suites not executed this audit | 31 |
| 41 | Production readiness | PARTIAL | 26–50% | CRITICAL | P1 | Yes | No | This document | 100 |
| 42 | Final audit | PARTIAL | 26–50% | CRITICAL | P1 | Yes | No | Prior reports are not this commit | 100 |
| 43 | Offline outbox | PARTIAL | 51–75% | CRITICAL | P1 | No | No | Queue exists; kill/reopen not verified | 23, 45 |
| 44 | Durable session storage | PARTIAL | 51–75% | CRITICAL | P1 | No | No | Web vault and mobile seal; not a DR session | 08 |
| 45 | Sync and recovery | PARTIAL | 51–75% | CRITICAL | P1 | No | No | Cursors exist; duplicate/orphan media possible | 11, 43 |
| 46 | Local storage security | PARTIAL | 51–75% | HIGH | P2 | No | No | At-rest seal; XSS can still use WebCrypto | 21 |
| 47 | Failure UX | PARTIAL | 51–75% | HIGH | P2 | No | No | User-facing errors; some paths still generic | 10 |
| 48 | Mobile auth | PARTIAL | 51–75% | CRITICAL | P2 | No | No | Android APK; iOS not installed | 04 |
| 49 | Mobile connect | PARTIAL | 51–75% | HIGH | P2 | No | No | Same API; device pass not re-run | 09 |
| 50 | Mobile chat | PARTIAL | 51–75% | CRITICAL | P1 | No | No | Needs latest APK; old sessions can fail decrypt | 10 |
| 51 | Mobile media | PARTIAL | 51–75% | HIGH | P2 | No | No | Photo/video/snap code; live send not verified | 12 |
| 52 | Mobile voice | PARTIAL | 51–75% | HIGH | P2 | No | No | Recorder exists; live note not verified | 13 |
| 53 | Mobile stickers | PARTIAL | 51–75% | LOW | P3 | No | No | Picker wired | 14 |
| 54 | Mobile snaps | PARTIAL | 51–75% | HIGH | P2 | No | No | Viewer and screenshot request | 15 |
| 55 | Mobile notifications | PARTIAL | 26–50% | HIGH | P1 | Yes | No | Expo token register; no live delivery | 66 |
| 56 | Mobile app lock | PARTIAL | 51–75% | HIGH | P2 | No | No | Biometric code; device pass not verified | 20 |
| 57 | Mobile privacy shield | PARTIAL | 51–75% | MEDIUM | P2 | No | No | Overlay on background | 22 |
| 58 | Mobile devices | PARTIAL | 51–75% | HIGH | P2 | No | No | List/revoke screens | 06 |
| 59 | Mobile hardening | PARTIAL | 26–50% | HIGH | P2 | No | No | No store listing, no device lab | 97 |
| 60 | Web auth session | PARTIAL | 76–90% | CRITICAL | P2 | No | No | Short access token, HttpOnly refresh | 04 |
| 61 | Web connect | PARTIAL | 76–90% | HIGH | P2 | No | No | Invite UI | 09 |
| 62 | Web chat | PARTIAL | 76–90% | CRITICAL | P2 | No | No | Live chat connected in prior deploys | 10 |
| 63 | Web media | PARTIAL | 51–75% | HIGH | P2 | No | No | Preview, encrypt, outbox | 12 |
| 64 | Web privacy UX | PARTIAL | 51–75% | HIGH | P2 | No | No | Shield and settings | 20 |
| 65 | Realtime infrastructure | PARTIAL | 51–75% | CRITICAL | P1 | No | No | In-process hub, not a cluster | 25 |
| 66 | Push worker | PARTIAL | 26–50% | HIGH | P1 | Yes | No | Adapters; OCI has no worker | 18, 30 |
| 67 | WebRTC calling | PARTIAL | 26–50% | HIGH | P1 | Yes | No | Client + signal routes; no media proof | 68 |
| 68 | TURN | NOT VERIFIED | 1–25% | HIGH | P1 | Yes | No | Optional env; no coturn in compose | 67 |
| 69 | Session lifecycle | PARTIAL | 51–75% | CRITICAL | P1 | No | No | Counters and failed-decrypt cleanup tested | 08 |
| 70 | Double Ratchet | BLOCKED | 0% | CRITICAL | P1 | Yes | No | Gate 1; test asserts BLOCKED | 07, 08 |
| 71 | Crypto migration | PARTIAL | 26–50% | HIGH | P2 | No | No | v1 kept; v2 blocked | 70 |
| 72 | Password recovery | PARTIAL | 26–50% | HIGH | P2 | No | No | Pages exist; email delivery not verified | 04 |
| 73 | Profile and avatar | PARTIAL | 51–75% | MEDIUM | P2 | No | No | Encrypted avatar upload | 05 |
| 74 | Reactions/voice/media API | PARTIAL | 51–75% | HIGH | P2 | No | No | Types and routes exist | 12–14 |
| 75 | API security hardening | PARTIAL | 51–75% | CRITICAL | P1 | No | No | Rate limits in compose; suite not re-run | 26 |
| 76 | Terraform foundation | PARTIAL | 1–25% | CRITICAL | P1 | Yes | No | `enable_*` defaults false | 34 |
| 77 | Private networking | NOT IMPLEMENTED | 1–25% | CRITICAL | P1 | Yes | No | Docker network only | 76 |
| 78 | IAM least privilege | NOT IMPLEMENTED | 1–25% | CRITICAL | P1 | Yes | No | Module gated off | 76 |
| 79 | Vault | NOT IMPLEMENTED | 0% | CRITICAL | P1 | Yes | No | Runtime secrets are host env | 02 |
| 80 | Prod data services | PARTIAL | 26–50% | CRITICAL | P1 | Yes | No | Docker PG/Redis, local media | 76 |
| 81 | Backup system | NOT VERIFIED | 1–25% | CRITICAL | P1 | Yes | No | `scripts/backup/pg-backup.sh` not run on OCI | 35 |
| 82 | Disaster recovery | NOT VERIFIED | 0% | CRITICAL | P1 | Yes | No | No restore drill evidence | 81 |
| 83 | Monitoring and alerts | NOT IMPLEMENTED | 1–25% | HIGH | P1 | Yes | No | Container health only | 29 |
| 84 | CI security | PARTIAL | 51–75% | HIGH | P2 | No | No | gitleaks, SAST, SBOM in CI | 33 |
| 85 | Branch protection | NOT VERIFIED | 0% | HIGH | P1 | Yes | No | GitHub settings not inspected | 33 |
| 86 | Automated E2E | PARTIAL | 26–50% | HIGH | P1 | No | No | `e2e/web` and API e2e not run | 93 |
| 87 | Load testing | NOT VERIFIED | 1–25% | MEDIUM | P2 | No | No | Script exists | 32 |
| 88 | Mobile performance | NOT VERIFIED | 0% | MEDIUM | P2 | No | No | No device trace | 50 |
| 89 | Web performance | NOT VERIFIED | 0% | MEDIUM | P2 | No | No | No LCP/INP | 62 |
| 90 | UI consistency | PARTIAL | 26–50% | MEDIUM | P3 | No | No | Shared tokens; phone not restyled | 37 |
| 91 | Mobile UX | PARTIAL | 51–75% | HIGH | P2 | No | No | Functional, not redesigned | 50 |
| 92 | Web UX | PARTIAL | 51–75% | HIGH | P2 | No | No | Shell shipped | 62 |
| 93 | User journeys | NOT VERIFIED | 26–50% | CRITICAL | P1 | Yes | No | Happy path used earlier; not a matrix | 86 |
| 94 | Frontend state audit | PARTIAL | 51–75% | HIGH | P2 | No | No | Outbox is source for sends | 43 |
| 95 | API contract | PARTIAL | 51–75% | HIGH | P2 | No | No | Client methods match routes used | 10 |
| 96 | Accessibility completion | NOT VERIFIED | 1–25% | MEDIUM | P2 | No | No | No axe run | 38 |
| 97 | Mobile acceptance | PARTIAL | 26–50% | CRITICAL | P1 | Yes | No | APK published; lab not run | 48–59 |
| 98 | Web acceptance | PARTIAL | 51–75% | CRITICAL | P1 | No | No | Chat loads; full checklist open | 60–64 |
| 99 | Cross-platform regression | NOT VERIFIED | 0% | CRITICAL | P1 | Yes | No | No phone↔web matrix this audit | 93 |
| 100 | Final production audit | PARTIAL | 26–50% | CRITICAL | P1 | Yes | No | This file; not a sign-off | 41 |

**Counts:** IMPLEMENTED 4 (01, 04, 07, 09). PARTIAL 74. NOT IMPLEMENTED 4 (77, 78, 79, 83). BROKEN 0. BLOCKED 1 (70). NOT VERIFIED 17 (24, 32, 35, 40, 68, 81, 82, 85, 87, 88, 89, 93, 96, 99, and the unverified slices of 40/81/82/85/87/88/89/93/96/99 plus 32, 35). DEFERRED 0.

NOT VERIFIED rows: 24, 32, 35, 40, 68, 81, 82, 85, 87, 88, 89, 93, 96, 99. That is 14. The status block uses 14 for NOT VERIFIED modules. Additional behaviors inside PARTIAL modules are listed as findings, not extra modules.

## Feature gaps that matter

| Module | Feature | Current | Required for production | Gap | Severity | Dependency | Size | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 70 | DH Double Ratchet | BLOCKED | Spec-level FS/PCS or a written v1 acceptance | No libsignal | P1 | 07, 08 | XL | Crypto review plus the existing BLOCKED test |
| 79 | Secret injection | Host env | OCI Vault, workload identity, rotation | Vault module off | P1 | 76 | L | Plan/apply in a non-prod compartment, then secret read without files in git |
| 81–82 | Backup restore | Script | Scheduled dump, off-box copy, restore drill | Not run on OCI | P1 | 03 | M | `pg-restore-verify` against a copy |
| 66 | Push delivery | Adapters | Worker plus FCM/APNs/Web Push secrets | Worker absent from compose | P1 | 30, 55 | M | Staging device receives “New message” only |
| 68 | TURN | Optional env | coturn or equivalent, short-lived creds | Not in compose | P1 | 67 | L | Two networks complete a call |
| 80 | Object storage | Local volume | Private bucket, no public URL | VM disk | P1 | 76 | L | Ciphertext object, denied anonymous GET |
| 77–78 | Network and IAM | Docker bridge | VCN, NSG, least-privilege IAM | Terraform disabled | P1 | 76 | L | `terraform plan` with enable flags in a sandbox |
| 83 | Alerts | Healthcheck | Disk, PG, Redis, 5xx, backup failure | No pager | P1 | 29 | M | Alert self-test fires |
| 85 | Release control | CI on push | Protected `main`, required checks | Unknown | P1 | 33 | S | GitHub ruleset screenshot or API |
| 43 | Crash recovery | Queue code | Kill app after encrypt, one send | Not executed | P1 | 45 | M | Device test |
| 99 | Cross-platform | Separate clients | Phone↔web text, photo, voice, snap | Not in this audit | P1 | 50, 62 | L | Scripted pair |
| 37 | Full visual system | Web shell | Phone and web same language | Android not restyled | P2 | 90 | L | Visual pass |
| 96 | WCAG proof | Some labels | axe plus one screen reader | Not run | P2 | 38 | M | axe on chat and auth |

## Security

| Area | Current | Required | Risk | Severity | Fix |
| --- | --- | --- | --- | --- | --- |
| E2EE | X3DH + AES-GCM + symmetric ratchet | Spec DR or accepted v1 | Weaker PCS than Signal | P1 | Gate 1 library or written acceptance |
| Keys | On-device; web vault seals at rest | Same, plus XSS threat noted | XSS can use subtle crypto | P2 | Keep CSP; do not claim XSS-proof |
| Auth | Register, login, refresh cookie | Verified email optional | OCI has verification off | P2 | Turn on when mail exists |
| Authz | Couple checks in services | Re-run IDOR tests | Stale if routes changed | P1 | `pnpm test:security` |
| Couple isolation | Tests in repo | Fresh pass | Not run today | P1 | Security suite |
| Push | Generic labels; sentinel stripped | Live provider still generic | Worker not running | P1 | Deploy worker after secrets |
| WebSocket | Auth on socket | Cluster-safe hub | Single process | P2 | Sticky sessions or a shared hub before a second API |
| WebRTC | Signal path | TURN | Calls fail off-LAN | P1 | Module 68 |
| Secrets | Compose env from server `.env` | Vault | Host compromise dumps JWT and DB | P1 | Module 79 |
| Logs | Push logs fingerprint, not token | Keep that | A future log could regress | P2 | CI check for token fields |
| Admin | Bootstrap password in env | MFA, no plaintext access | Admin is powerful | P2 | MFA and audit |

No secret values are copied here. Compose contains placeholder S3 keys (`local-unused`) because `MEDIA_STORAGE=local`. That is not a cloud credential. A repo-wide secret scan was not executed in this audit (CI runs gitleaks). **Secret scan this session: NOT VERIFIED.**

## E2EE

Encryption and decryption run in `packages/crypto` on the client. Media uses `encryptMedia` before upload. The API stores ciphertext and envelope bytes. Push bodies are allowlisted in `apps/worker/src/push-adapters.ts`.

| Capability | Status |
| --- | --- |
| Identity, signed prekey | IMPLEMENTED |
| X3DH | IMPLEMENTED |
| Symmetric ratchet | IMPLEMENTED |
| DH ratchet / Double Ratchet | BLOCKED |
| Forward secrecy (symmetric) | PARTIAL |
| Post-compromise security | NOT IMPLEMENTED |
| Session durability | PARTIAL |
| Server plaintext messages | Not in the send path; not re-proven with a live sentinel today |
| Snaps / voice / photo / video ciphertext | Unit sentinels PASS |

Test evidence: `pnpm --filter @quepii/crypto test` — 24 pass, including “Module 70 Double Ratchet is BLOCKED (Gate 1)” and “current protocol is X3DH + symmetric ratchet v1”.

## Reliability

Outbox idempotency key is the message id. Flush is single-flight. A lost response after upload can leave an extra ciphertext object. Offline kill/reopen was not executed. Delivery state is separate from “queued”. Own ciphertext is not decrypted (`LOCAL_COPY_UNAVAILABLE`). Messages from an old one-time prekey can stay undecryptable; that is data already on the server, not a new bug.

## Infrastructure

Live shape is documented in `infrastructure/terraform/main.tf`: single VM, Caddy, compose. `enable_network_resources`, `enable_iam_resources`, `enable_vault_resources`, and `enable_data_resources` default to **false**. Applying Terraform today does not build a VCN, Vault, or managed database.

| Component | Current | Required | Status | Blocker | Work |
| --- | --- | --- | --- | --- | --- |
| OCI compute | One VM | At least a recoverable VM | PARTIAL | Yes for prod | Backups first |
| Terraform | Files, disabled | Reviewed plan | PARTIAL | Yes | Sandbox apply |
| VCN / NSG | Absent | Private subnets | NOT IMPLEMENTED | Yes | Module 77 |
| IAM | Absent | No tenancy-admin app | NOT IMPLEMENTED | Yes | Module 78 |
| Vault | Absent | Runtime secrets | NOT IMPLEMENTED | Yes | Module 79 |
| PostgreSQL | Docker, password | Private, backed up | PARTIAL | Yes | Restore drill |
| Redis | Docker, requirepass, 64mb LRU | Private, monitored | PARTIAL | Yes | Alert on evictions |
| Object storage | Local volume | Private bucket | PARTIAL | Yes | Module 80 |
| Backups | Script | Off-box + restore | NOT VERIFIED | Yes | Run on a copy |
| DR | None observed | Runbook proven | NOT VERIFIED | Yes | Module 82 |
| Monitoring | Health URLs | Alerts | NOT IMPLEMENTED | Yes | Module 83 |
| TLS | Caddy | Keep | PARTIAL | No | Cert expiry alert |
| CI | GitHub Actions | Required checks | PARTIAL | Yes | Branch protection |

Redis `allkeys-lru` can drop push dedupe keys under memory pressure. That is a P2 until the worker is the only consumer.

## Backups, DR, incidents, rollback

`scripts/backup/pg-backup.sh` dumps Postgres and writes a manifest. It was not run against the OCI container in this audit. Object storage (local media) and Redis AOF are not in that script. RPO/RTO are undefined.

If the VM disk is destroyed, recovery is **not demonstrated**. Encrypted message rows might return from a future dump; client private keys will not, because they are not on the server. Users would need new sessions.

Rollback: web and API images can be retagged if the previous image is still on the host. That was not tested. Mobile rollback is “install an older APK” only if one was kept. SQL down migrations exist for early files; a forward-fix is safer than assuming every migration reverses.

Incident runbooks for leaked JWT, leaked DB password, or a bad push key were not verified as operational documents.

## Web, Android, iOS

| Feature | Web | Android | iOS | Cross-platform | Status |
| --- | --- | --- | --- | --- | --- |
| Auth | Live | APK | Not installed | Not retested | PARTIAL |
| Connection | Live UI | Code | Not installed | NOT VERIFIED | PARTIAL |
| Messaging | Live | Needs current APK | Not installed | NOT VERIFIED | PARTIAL |
| Offline | Code | Code | Not installed | NOT VERIFIED | PARTIAL |
| Media / voice / snaps | Code, deployed | Code in APK | Not installed | NOT VERIFIED | PARTIAL |
| Notifications | Hidden-tab notice | Token register | Not installed | Provider NOT VERIFIED | PARTIAL |
| Calling | UI + signal | UI + signal | Not installed | Media NOT VERIFIED | PARTIAL |
| Devices / lock / privacy | Settings | Screens | Not installed | NOT VERIFIED | PARTIAL |
| Accessibility / performance | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED |

## Push and WebRTC

Push: privacy unit tests passed (8). `docker-compose.oci.yml` has no worker. `FCM_SERVER_KEY`, `APNS_AUTH_TOKEN`, and `VAPID_*` are not in that compose file. Real device delivery: **NOT VERIFIED**.

WebRTC: signaling and client controllers exist. TURN is optional config and is not a compose service. A completed call on two networks: **NOT VERIFIED**. Do not mark calling production-ready.

## Accessibility and performance

Not measured in this audit. Treat both as NOT VERIFIED. They are P2 for a controlled beta and P1 only if a launch promises WCAG or a latency SLO.

## Testing this session

| Command | Expected | Actual | Result |
| --- | --- | --- | --- |
| `git status --short` | inspect | empty | clean tree |
| `pnpm --filter @quepii/crypto test` | pass | 24 pass | PASS |
| worker `push-adapters` + `job-policy` tests | pass | 8 pass | PASS |
| `pnpm test:security` | — | not run | NOT VERIFIED |
| `pnpm test:e2e` | — | not run | NOT VERIFIED |
| restore drill | — | not run | NOT VERIFIED |

## Beta and production blockers

### Controlled beta blockers

None that stop two trusted people from sending encrypted text on web, if they accept the conditions below. A broken decrypt on old phone sessions is a support issue, not a new P0.

### Public beta blockers (P1)

1. **70** — Double Ratchet blocked while the cryptography spec describes it. Accept v1 in writing or implement Gate 1. Verify with the protocol test staying honest.
2. **79** — Secrets live in the host env file. Move JWT, DB, and Redis passwords to a vault and prove the app boots.
3. **81–82** — No restore evidence. Take a dump, restore to a scratch database, read a ciphertext row.
4. **66** — No push worker on the VM. Add the worker only after provider secrets exist, then send one generic notification.
5. **68** — No TURN. Calls are not a public feature until a two-network call works.
6. **28/80** — Media on the VM disk. Move ciphertext to a private bucket or document the single-disk risk as accepted for beta only.
7. **83** — No alerts. At least disk-full, health failure, and backup failure.
8. **40** — Security suite not run on this commit. Run it and keep the log.
9. **99** — No fresh phone↔web pass.
10. **85** — Branch protection not shown. Require CI on the release branch.

### Must not be deferred

Couple authorization, client-side encryption, no plaintext push, no public media URLs, device revoke actually cutting sessions, and a tested database restore before any public signup link.

### Can be deferred for a controlled beta

Light/dark polish, notification history UI, screenshot blocking claims, stickers, load-test thresholds, SBOM polish, three-column chat, iOS until a device exists. Risk of deferring iOS is zero if iOS is not offered.

## Critical path

```text
Write v1 crypto acceptance or start Gate 1
        ↓
Backup + restore drill on a copy of Postgres
        ↓
Secret storage off the shell history
        ↓
Alert on health and disk
        ↓
Re-run API security tests
        ↓
Phone↔web message, photo, voice, snap
        ↓
Add push worker only with real credentials
        ↓
TURN and one real call, or hide calling
        ↓
iOS when a device exists
        ↓
Branch protection
        ↓
Public beta
```

## Go-live checklist

- [ ] Security suite on this commit
- [x] E2EE v1 unit tests (not full DR)
- [x] Auth code and live login path (prior deploys)
- [ ] Authz suite re-run
- [ ] Couple isolation suite re-run
- [x] Messaging code path
- [ ] Offline kill/reopen
- [ ] Sync recovery drill
- [ ] Media on private object storage
- [ ] Voice live exchange
- [ ] Snap live exchange
- [ ] Notifications on a real device
- [ ] WebRTC with TURN
- [ ] Device revoke re-test
- [ ] App lock on a device
- [ ] Privacy settings re-test
- [x] Database running
- [ ] Redis eviction understood under load
- [ ] Object storage
- [ ] Vault
- [ ] Terraform applied
- [ ] OCI private networking
- [ ] IAM
- [ ] Backups scheduled
- [ ] Restore proven
- [ ] Monitoring
- [ ] Alerts
- [x] CI workflows present
- [ ] Branch protection
- [ ] Web acceptance checklist
- [ ] Android acceptance checklist
- [ ] iOS acceptance
- [ ] Cross-platform regression
- [ ] Accessibility
- [ ] Performance
- [ ] Incident response
- [ ] Rollback rehearsal
- [ ] Final audit sign-off

## Top issues

**Production blockers (P1, no P0 proven today)**

1. Module 70 — protocol is not Double Ratchet.
2. Module 79 — host env secrets.
3. Modules 81–82 — restore not proven.
4. Module 66 — push not delivered.
5. Module 68 — TURN absent.
6. Module 80 — media on local disk.
7. Module 83 — no alerts.
8. Module 40 — security tests not run on this commit.
9. Module 99 — no cross-platform proof.
10. Module 85 — release controls unverified.

**High-risk follow-ons:** Redis LRU, single API process, email verification off, orphan media, undecryptable historical messages, XSS vs WebCrypto, admin without MFA, no off-box backup of media, image rollback untested.

**After launch:** visual parity, notification center, command palette, load tuning, analytics.

## Roadmap

| Phase | Modules | Done when |
| --- | --- | --- |
| 0 | 70 or a written v1 waiver | Protocol statement matches code |
| 1 | 40, 26, 75 | Security suite pass attached |
| 2 | 43, 45, 99 | One offline and one phone↔web pass |
| 3 | 79, 81, 82, 83, 80 | Restore drill and an alert |
| 4 | 66, 55, 18 | One privacy-safe push on a device |
| 5 | 67, 68 | Call or feature hidden |
| 6 | 76–78 | Sandbox Terraform plan |
| 7 | 48–59, 97 | iOS only if shipping iOS |
| 8 | 86, 96, 32 | E2E and one a11y pass |
| 9 | 85, 33 | Protected branch |
| 10 | 100 | Re-score; do not reuse this file as proof |

## Verdict

```text
QUEPII PRODUCTION READINESS

CURRENT STAGE:
STAGE 4

CONTROLLED BETA:
READY WITH CONDITIONS

PUBLIC BETA:
NOT READY

FULL PRODUCTION:
NOT READY

OVERALL READINESS:
46%

P0 BLOCKERS:
0

P1 BLOCKERS:
10

P2 FINDINGS:
12

P3 FINDINGS:
4

NOT VERIFIED:
14

IMPLEMENTED MODULES:
4

PARTIAL MODULES:
77

NOT IMPLEMENTED MODULES:
4

BROKEN MODULES:
0

BLOCKED MODULES:
1

DEFERRED MODULES:
0

SECURITY:
PARTIAL

E2EE:
PARTIAL

CORE MESSAGING:
PARTIAL

OFFLINE & SYNC:
PARTIAL

PUSH NOTIFICATIONS:
PARTIAL

WEBRTC:
PARTIAL

DATABASE:
PARTIAL

BACKUPS:
PARTIAL

DISASTER RECOVERY:
PARTIAL

OCI INFRASTRUCTURE:
PARTIAL

SECRETS MANAGEMENT:
NOT READY

MONITORING:
PARTIAL

CI/CD:
PARTIAL

WEB:
PARTIAL

ANDROID:
PARTIAL

iOS:
NOT VERIFIED

ACCESSIBILITY:
NOT VERIFIED

PERFORMANCE:
NOT VERIFIED

CROSS-PLATFORM:
NOT VERIFIED

FINAL GO-LIVE DECISION:
NOT READY
```

PARTIAL module count is 100 − 4 implemented − 4 not implemented − 1 blocked − 14 not verified = 77.

Controlled beta conditions: tell testers there is no reliable phone push, calls are unverified, iOS is unsupported, the server is one disk, and old sessions may not decrypt. Do not open a public signup link until the P1 restore, secret, security-suite, and cross-device items are done.

## Implementation update — 2026-10-09

Work landed on the live VM and in this repo. Items not listed here stay as scored above.

| Item | What shipped | Still open |
| --- | --- | --- |
| 66 / 30 Push worker | `quepii-worker` is in `docker-compose.oci.yml` and running. It expires snaps, deletes abandoned uploads, and drains the Redis push outbox. | FCM, APNs, and Web Push credentials are not set. A device has not received a notification. |
| 68 TURN | coturn is on the host network with an HMAC secret that matches the API. The secret is only in the server env file. | A call across two networks was not placed. The cloud firewall for UDP/TCP 3478 was not confirmed. |
| 81–82 Backup | `pg-backup.sh` produced a dump. That dump restored into a scratch database; message rows were counted; the scratch database was dropped. A daily cron is installed. | The dump sits on the same VM disk. It is not encrypted and not copied off the box. Media files are not in the dump. |
| 83 Alerts | A health watch runs every five minutes and appends `ok` or `ALERT` to `~/quepii-health.log`. | There is no pager. Disk-full and backup-failure are not wired to an external notifier. |
| 80 Media | Ciphertext stays on the private Docker volume. Nothing is served as a public object URL. | It is still one disk, not a private bucket. |
| 70 Crypto | `docs/CRYPTO_V1_ACCEPTANCE.md` records X3DH plus the symmetric ratchet as the shipping protocol. | Double Ratchet stays BLOCKED. No custom ratchet was added. |
| Redis | Eviction is `volatile-ttl`, so keys without a TTL are not dropped to free memory. | The 64mb cap can still reject writes when memory is full. |

Public beta and full production stay **NOT READY**. A request to mark every module 100% does not change that. Double Ratchet, OCI Vault, private networking, live push providers, a two-network call, branch protection, iOS, and a phone-to-web pass still need a reviewed library, cloud credentials, or a device. Login now locks an email hash for 15 minutes after 8 failures. SMTP delivery uses Nodemailer when `EMAIL_DELIVERY_MODE=smtp` and `EMAIL_SMTP_URL` are set; neither is set on the server, so mail is still not delivered.
