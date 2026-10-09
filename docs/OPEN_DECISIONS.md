# Quepii — Open Decisions

## OD-001 — Signal-compatible library selection

| Field | Detail |
|-------|--------|
| Question | Which libsignal-compatible library is used on Android, iOS, and Web? |
| Why it matters | CRYPTOGRAPHY_SPEC forbids custom protocols; production E2EE depends on Gate 1. |
| Options | `@signalapp/libsignal-client` (native bindings); `@privacyresearch/libsignal-protocol-typescript`; platform native Signal SDKs |
| Security | Prefer maintained Signal official bindings; avoid unmaintained forks |
| Privacy | Library must keep private keys local |
| Recommended default | Keep shipping `@quepii/crypto` v1 (X3DH + symmetric ratchet). Do not claim Signal Double Ratchet. Integrate an official libsignal-compatible library only after Gate 1. |
| Decision | **PENDING Gate 1** — v1 is in the product; full Double Ratchet is BLOCKED |

## OD-002 — Primary authentication method for v1

| Field | Detail |
|-------|--------|
| Question | Email+password vs phone OTP vs passkey-first? |
| Why it matters | API_SPEC lists multiple methods; SECURITY_MODEL requires enumeration resistance |
| Options | Email+password; phone OTP; WebAuthn/passkeys; OAuth |
| Security | Passkeys strongest phishing resistance; password needs Argon2id + rate limits |
| Recommended default | Email+password (+ device identity) for API v1; add passkeys next |
| Decision | **ACCEPTED** — email+password + device-bound sessions for current milestone |

## OD-003 — Web session storage

| Field | Detail |
|-------|--------|
| Question | Where do web refresh tokens live? |
| Options | HttpOnly Secure cookie; WebAuthn-wrapped IndexedDB; sessionStorage (interim) |
| Security | sessionStorage is XSS-reachable; cookies need CSRF strategy |
| Recommended default | Move to HttpOnly SameSite cookies + CSRF for cookie auth, or Bearer-only with WebAuthn wrap |
| Decision | **INTERIM** sessionStorage; tracked as security gap |

## OD-004 — WebSocket authentication transport

| Field | Detail |
|-------|--------|
| Question | Query param `access_token` vs first-message auth? |
| Security | Query tokens may leak via logs/Referer |
| Recommended default | Prefer Authorization header or first WS frame; keep query only for constrained browsers |
| Decision | **BOTH supported**; document preference for non-query |

## OD-005 — Profile photo classification

| Field | Detail |
|-------|--------|
| Question | Are profile photos private (encrypted) or intentionally public? |
| Recommended default | Encrypted / partner-visible only until product explicitly requires public avatars |
| Decision | **PENDING product confirmation** — schema allows media_id; no public CDN yet |

## OD-006 — Data classification taxonomy conflict

| Field | Detail |
|-------|--------|
| Question | Which classification scheme is canonical when docs disagree? |
| Why it matters | `DATA_CLASSIFICATION` uses C0–C5 (C4 = content plaintext, C5 = secrets). `PRIVACY_MODEL` reuses C2–C5 with different meanings (tokens at C4). `SECURITY_MODEL` uses Level 0–4 and lumps messages + keys. |
| Options | Align all docs; pick one canonical matrix |
| Security / Privacy | Misclassification risks logging ciphertext or treating tokens as non-secrets |
| Recommended default | **`DATA_CLASSIFICATION.md` is storage/handling source of truth.** Treat auth tokens as C5-class; ciphertext remains high-sensitivity (never log); do not downgrade encrypted envelopes. |
| Decision | **ACCEPTED** — DATA_CLASSIFICATION canonical; PRIVACY/SECURITY naming to be reconciled in a later doc edit |

## OD-007 — Auth registration flow (verify-first vs password-first)

| Field | Detail |
|-------|--------|
| Question | API_SPEC shows `POST /auth/register` → verification code → session; current API accepts email+password and creates an active user immediately. |
| Why it matters | Enumeration resistance, abuse, and email ownership proofs |
| Options | Keep password-first for milestone; add `/auth/verify` OTP gate before activation |
| Security | Verify-first reduces spam accounts; password-first is simpler for local/dev tests |
| Recommended default | Keep current path for local milestone; add email verification gate before production |
| Decision | **INTERIM** password-first; production blocker listed in `PRODUCTION_READINESS_REPORT.md` |

## OD-008 — Delivery / ack endpoint naming

| Field | Detail |
|-------|--------|
| Question | API_SPEC uses `POST /v1/messages/:id/ack` and `/read`; implementation exposes `POST /v1/messages/:id/delivery`. |
| Why it matters | Client contract consistency |
| Recommended default | Add thin aliases (`/ack`, `/read`) mapping to delivery service; keep `/delivery` as internal synonym |
| Decision | **PENDING** — aliases next messaging pass |

## OD-009 — Connection state machine richness

| Field | Detail |
|-------|--------|
| Question | PRODUCT_SPEC lists `PENDING/ACTIVE/REJECTED/CANCELLED/DISCONNECTED/EXPIRED/BLOCKED`; current DB uses `connected`/`disconnected` plus invitation statuses. |
| Recommended default | Keep invitation statuses for pre-connect; map ACTIVE→`connected`, DISCONNECTED→`disconnected`; add `blocked` via `blocks` table (not connection status) |
| Decision | **ACCEPTED** for v1 — blocks are separate; expand connection statuses only if product requires pending mutual-accept beyond redeem |

## OD-010 — Push notification copy

| Field | Detail |
|-------|--------|
| Question | SECURITY allows “New message from your partner”; PRIVACY prefers fully generic. |
| Recommended default | Default **generic** (“You have a new message”); partner hint only if user enables previews |
| Decision | **ACCEPTED** — matches `notification_preferences.show_preview` default `false` |
