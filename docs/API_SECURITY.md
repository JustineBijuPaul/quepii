# Quepii — API Security (Module 26)

**Updated:** 2026-10-01

## Security boundary

```text
Client (plaintext + keys)
  → TLS + Bearer access token
  → Fastify API (authn → device/session → authz → validate → rate limit)
  → PostgreSQL / Redis / object storage (ciphertext + metadata only)
```

The API never decrypts private messages or media. Clients must not be trusted for ownership claims (`userId`, `deviceId`, `conversationId` in body are validated against server state).

## Authentication model

| Mechanism | Usage |
| --------- | ----- |
| Bearer JWT access token | Primary API + WS auth |
| Refresh token (hashed server-side) | Rotation; reuse → revoke |
| Device binding | JWT claims include `deviceId`; middleware checks device active |
| Session validity | Revoked/expired sessions fail closed |

CSRF: Bearer-only API (no cookie session). CSRF tokens are not required for the current model. Cookie migration would require CSRF + SameSite.

## Global controls

| Control | Implementation |
| ------- | -------------- |
| Helmet | `@fastify/helmet` (CSP disabled for JSON API) |
| CORS | Explicit `corsOrigins` from env — not `*` |
| Rate limit | Global + auth-route tighter limits |
| Body limit | `105 MiB` (ciphertext media uploads) |
| Cache-Control | `no-store` on responses by default |
| Request ID | `X-Request-ID` (client or generated) |
| Errors | Stable `{ error: { code, message, requestId } }` — no stack/SQL/secrets |
| Path IDs | `parseUuidParam` before DB (400 on malformed) |

## Authorization pattern

```text
authenticated user → active device → active session → valid account
  → couple / conversation membership → resource ownership or partner scope
```

IDOR expectation: `403` / `404` / safe equivalent. Cross-user media, devices, snaps, reports, and sync cursors are tested in `apps/api/tests/security/`.

## Rate limiting (high level)

| Surface | Keying |
| ------- | ------ |
| Auth (register/login/refresh/verify) | IP + endpoint (`AUTH_RATE_LIMIT_*`) |
| Global API | IP window (`RATE_LIMIT_*`) |
| Reports | Account-scoped application limit |
| WebSocket events | Per-user Redis counter |
| Presence/typing | Couple-scoped + ephemeral TTL |

## Idempotency

| Operation | Mechanism |
| --------- | --------- |
| Send message | Client `message_id` + optional `Idempotency-Key` |
| Delivery/read ack | Status transitions are monotonic |
| Connection redeem | Invite single-use |
| Media upload session | Opaque `media_id` |

## API inventory (summary)

### Public / health

| Method | Path | Auth |
| ------ | ---- | ---- |
| GET | `/health`, `/v1/health` | No |
| GET | `/ready`, `/v1/ready` | No |
| GET | `/v1/health/metrics` | No (privacy-safe counters only) |

### Auth

| Method | Path | Auth | Notes |
| ------ | ---- | ---- | ----- |
| POST | `/v1/auth/register` | No | Rate limited |
| POST | `/v1/auth/login` | No | Device registration |
| POST | `/v1/auth/refresh` | No | Token rotation |
| POST | `/v1/auth/logout` | Yes | |
| POST | `/v1/auth/logout-all` | Yes | |
| POST | `/v1/auth/verify/*` | No | Rate limited |
| POST | `/v1/auth/password/change` | Yes | Revokes sessions |

### Account / privacy / security

| Method | Path | Auth |
| ------ | ---- | ---- |
| GET/PATCH/DELETE | `/v1/me` | Yes |
| GET/PATCH | `/v1/privacy/settings` | Yes |
| GET/PATCH | `/v1/notification/preferences` | Yes |
| GET/PATCH | `/v1/security/settings` | Yes |
| GET | `/v1/security/events` | Yes (owner-scoped) |

### Devices / crypto / connection

| Method | Path | Auth |
| ------ | ---- | ---- |
| GET/POST | `/v1/devices` | Yes |
| POST | `/v1/devices/:id/revoke\|verify` | Yes (owner) |
| POST/GET | `/v1/crypto/prekeys*` | Yes |
| GET/POST | `/v1/connection*` | Yes |

### Messaging / sync / media / snaps

| Method | Path | Auth |
| ------ | ---- | ---- |
| POST | `/v1/messages` | Yes + couple |
| GET | `/v1/sync`, `/v1/conversations/:id/*` | Yes + membership |
| POST | `/v1/messages/:id/delivery\|ack` | Yes |
| POST/PUT/GET/DELETE | `/v1/media*` | Yes + ownership/partner |
| POST/GET/DELETE | `/v1/snaps*` | Yes + couple |
| GET | `/v1/stickers/packs*` | Yes |

### Presence / push / calls / links / blocks / reports / WS

| Method | Path | Auth |
| ------ | ---- | ---- |
| GET/POST | `/v1/presence` | Yes + couple |
| POST/DELETE | `/v1/notifications/devices*` | Yes |
| POST/GET | `/v1/calls*` | Yes + couple |
| POST | `/v1/link-preview` | Yes (local_only, no fetch) |
| GET/POST/DELETE | `/v1/blocks*` | Yes |
| POST | `/v1/reports` | Yes + partner |
| GET | `/v1/ws` | Yes (WS first-message / protocol) |

No admin, webhook, or debug APIs are registered in `apps/api/src/main.ts`.

### Routes present in code but not yet named in `API_SPEC.md`

| Method | Path | Notes |
| ------ | ---- | ----- |
| GET | `/v1/health/metrics` | Privacy-safe process metrics (Module 29) |
| GET | `/v1/security/events` | Owner-scoped security event list (Module 29) |
| GET | `/ready`, `/v1/ready` | Readiness (DB + Redis) |

Document these in `API_SPEC.md` when the next API-spec sync pass runs; behavior is intentional and authenticated/public as listed above.

## Mass assignment

Profile PATCH whitelists `display_name` / `username` via Zod. Fields like `role`, `isAdmin`, `status`, `email_verified` are ignored/rejected.

## Tests

`apps/api/tests/security/modules-26-30.test.ts` plus earlier auth/IDOR/E2EE suites.
