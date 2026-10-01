# Quepii — Backend Security (Module 27)

**Updated:** 2026-10-01

## Trust boundaries

```text
Internet clients
    │ TLS
    ▼
API process (Node/Fastify)
    ├── PostgreSQL (parameterized queries via `pg`)
    ├── Redis (ephemeral presence, RL, WS fan-out, push outbox)
    ├── Object storage / local ciphertext dir
    └── Worker process (same DB/Redis/storage; no plaintext jobs)
```

Clients are untrusted. Workers re-validate resource state before destructive actions.

## Service-layer authorization

Sensitive checks live in services, not only route handlers:

- Messages: conversation membership + block checks
- Media: owner or same active connection
- Calls / presence / snaps: active couple
- Devices: owner-only revoke/verify
- Crypto prekeys: self or active partner

A second entry point (WS, worker) must not bypass these rules for user-facing operations.

## Database access

- Parameterized SQL only (`$1…$n`); no string-concatenated queries
- Path parameters validated as UUIDs before query (`parseUuidParam`)
- Credentials via env (`DATABASE_URL`); never in frontend bundles
- Application user should be least-privilege in production (ops Module 34)

## Secrets management

| Secret class | Source |
| ------------ | ------ |
| JWT / refresh secrets | Env (`JWT_*`) |
| DB / Redis URLs | Env |
| S3/MinIO keys | Env |
| TURN credentials | Env; short-lived API mint |
| Push provider keys | Env (adapters TBD) |

`.env.example` uses placeholders. Real secrets must not be committed. Pino redacts `authorization`, cookies, passwords, tokens, ciphertext paths.

## SSRF

`POST /v1/link-preview` is **local_only** — no outbound HTTP fetch. Client URL parsing rejects private/reserved hosts and dangerous schemes (`packages/shared/src/links.ts`).

If remote fetch is ever added, it must use DNS rebinding-safe resolution, private-IP blocklists, redirect limits, and provider allowlists.

## Command execution

No `child_process` / `exec` / `spawn` usage in `apps/api` or `apps/worker`.

## File handling

- Media stored as opaque object keys (UUID-based)
- Uploads are ciphertext blobs (`application/octet-stream`)
- Size caps via Zod `encrypted_size` + Fastify `bodyLimit`
- No server-side image/video decode or thumbnail generation

## WebSocket security

- Auth required before event processing
- Device/session revocation closes sockets
- Envelope validation + per-user rate limits
- Client-supplied `userId` / `coupleId` ignored for authorization

## Admin surface

No admin HTTP routes are exposed. Future admin APIs must require strong auth, role checks, audit events, and rate limits.

## Attack tests

Covered in security suites: SQLi path (400, no Postgres leak), mass assignment, IDOR, revoked device, SSRF host rejection, WS unauthorized.
