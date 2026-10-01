# Quepii — Storage Security (Module 28)

**Updated:** 2026-10-01

## Storage inventory

| Storage | Data | Classification | Encryption | Retention | Access |
| ------- | ---- | -------------- | ---------- | --------- | ------ |
| PostgreSQL | Accounts, devices, sessions (hashed refresh), message ciphertext metadata, media metadata, security/audit events | SENSITIVE / ENCRYPTED_SENSITIVE / SECRET | Platform at-rest + app hashes for secrets | Product + legal | Backend only |
| Redis | Presence, typing, rate limits, WS fan-out, push outbox (metadata) | INTERNAL / SENSITIVE | Transport; platform at-rest | TTL / ephemeral | Backend only |
| Object storage / local media dir | Media **ciphertext** blobs | ENCRYPTED_SENSITIVE | Client E2EE + storage encryption | Lifecycle + GC worker | Signed/authorized API |
| Temporary FS | Local ciphertext staging when `MEDIA_STORAGE=local` | ENCRYPTED_SENSITIVE | OS permissions | Minimal; GC tombstones | Backend |
| Logs | Security/ops metadata | SENSITIVE | Platform | Ops policy | Restricted |

Private keys and plaintext messages are **never** server-stored.

## Data classification examples

| Example | Class |
| ------- | ----- |
| Sticker pack catalog | INTERNAL |
| Username / display name | SENSITIVE |
| Message ciphertext column | ENCRYPTED_SENSITIVE |
| Media object ciphertext | ENCRYPTED_SENSITIVE |
| Refresh token hash | SECRET |
| Identity private key | CRYPTOGRAPHIC_SECRET (client only) |

## Object storage rules

- Buckets/containers must not be public
- Object keys are opaque (UUID-derived), not `/user123/hello.jpg`
- Clients never receive permanent storage credentials
- Upload/download via authorized API paths or short-lived signed URLs
- Worker GC deletes ciphertext for soft-deleted / expired media and tombstones `object_key` to `deleted/<id>`

## Signed URLs

When S3 presign is enabled:

- Short TTL
- Single-object binding
- Issued only after authz (`assertMediaAccess`)

Prefer streaming through the API in local/dev (`PUT/GET /v1/media/:id/content`) to keep credentials server-side.

## Media E2EE flow

```text
Client plaintext → encrypt → ciphertext upload → object storage
Partner authorized download → client decrypt
```

Sentinel for regression: `QUEPII_STORAGE_PRIVATE_SENTINEL_26_30` must not appear as plaintext in API responses, DB rows intended for content, or push outbox.

## Authorization for downloads

```text
auth user + active device/session
  → media exists, complete, not deleted/expired
  → owner OR same active connection
```

Strangers receive 403/404.

## Redis

- Holds ephemeral coordination state only
- Push outbox payloads are type + opaque IDs (no plaintext)
- Presence/typing keys expire via TTL

## Deletion semantics

| Action | Logical | Physical |
| ------ | ------- | -------- |
| Message delete (client) | Metadata flags as designed | Ciphertext may remain until retention/GC |
| Snap expire | `snaps.deleted_at` + media soft-delete | Worker deletes object |
| Account deletion | `deletion_jobs` worker | Media delete, connection teardown, PII nulling |
| Device revoke | Sessions/tokens revoked | Not a storage wipe of partner ciphertext |

Do not claim cryptographic erasure of all backups — backup retention is an ops concern (Module 35).

## Tests

- Media IDOR + ciphertext upload (`modules-26-30`, `sync-media-snaps`)
- E2EE sentinel not in push outbox
- Expired media returns 410 where applicable
