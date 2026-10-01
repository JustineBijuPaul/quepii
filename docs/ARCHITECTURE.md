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

`auth` · `users` · `devices` · `connections` · `messages` · `crypto` · `privacy` · `security` · `health` (+ media/snaps/calls/presence/notifications/reports planned)

Layering: routes → application services → repositories (`pg`) → PostgreSQL.

## Realtime

Authenticated WebSocket at `/v1/ws`. Events are authorized per payload; sync remains source of truth.

## Data stores

| Store | Role |
|-------|------|
| PostgreSQL | Durable ciphertext + metadata |
| Redis | Ephemeral presence/rate-limit (not message DB) |
| Object storage | Encrypted blobs only |
| Client secure storage | C5 secrets |
