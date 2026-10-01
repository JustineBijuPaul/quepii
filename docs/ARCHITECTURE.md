# Architecture

## Trust boundary

```text
┌──────────────────────────────────────────┐
│              TRUSTED ENDPOINT            │
│ Plaintext · Private Keys · Crypto        │
└──────────────────┬───────────────────────┘
                   │ E2EE
                   ▼
┌──────────────────────────────────────────┐
│            QUEPII INFRASTRUCTURE         │
│ Auth · Authz · Ciphertext · Metadata     │
└──────────────────────────────────────────┘
```

## Backend modules

`auth` · `users` · `devices` · `connections` · `messages` · `crypto` · `media` · `snaps` · `stickers` · `links` · `presence` · `notifications` · `calls` · `blocks` · `reports` · `privacy` · `security` · `health`

Layering: routes → application services → repositories (`pg`) → PostgreSQL.

## Realtime

Authenticated WebSocket at `/v1/ws` for presence, typing, call signaling, and message delivery hints. Redis pub/sub fan-out enables multi-instance delivery. Events are authorized per payload; sync remains source of truth for durable ciphertext. See `docs/REALTIME_ARCHITECTURE.md`.

## Data stores

| Store | Role |
|-------|------|
| PostgreSQL | Durable ciphertext + metadata |
| Redis | Ephemeral presence/rate-limit (not message DB) |
| Object storage | Encrypted blobs only |
| Client secure storage | C5 secrets |
