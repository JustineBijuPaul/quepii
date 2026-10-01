# Modules 11–15 — Sync, Media, Voice, Stickers/Reactions, Snaps

**Updated:** 2026-10-01

## Message synchronization (11)

- Opaque cursor: `base64url(JSON({v:1,t,i,c?}))` via `encodeSyncCursor`
- `GET /v1/sync` — active conversation incremental sync
- `GET /v1/conversations/:id/messages` and `/sync` — conversation-scoped
- Tombstones for deleted/expired messages (no ciphertext reintroduction)
- Ack: `POST /v1/messages/:id/ack` and `/delivery`
- Device bookmark table `device_sync_cursors` (resume aid only; auth still required)

**Ordering:** `(server_received_at, id)` descending. Client clocks are not authoritative.

**New device history:** ciphertext only after device auth + connection membership + client crypto trust. No plaintext history.

## Encrypted media pipeline (12)

```text
encrypt locally (AES-256-GCM) → upload-session → PUT ciphertext → complete (hash verify) → E2EE message carries media_id + key
```

- Storage: `MEDIA_STORAGE=local|s3` (local used for tests/dev when MinIO unavailable)
- Opaque object keys (`o/xx/...`)
- Download authorized by owner or active partner connection
- Size limits per kind (image/video/voice/file)

**Limitation:** deleting server objects does not erase already-downloaded client copies.

## Voice notes (13)

Voice notes use media `kind=voice_note` + `message_type=voice_note` E2EE envelope.  
Max duration hint: 180s. No server raw-audio endpoint.

## Stickers & reactions (14)

- Builtin packs: `GET /v1/stickers/packs` — opaque `sticker_key`, no remote URLs
- Sticker/reaction **content** travels in E2EE message ciphertext (`message_type=sticker|reaction`)
- Server authorizes message send via conversation membership; reactions are not a separate plaintext table

## Snaps (15)

Lifecycle: create (message+media) → deliver → open (atomic `FOR UPDATE`) → expire/delete.

- View-once: concurrent open → one winner (`SNAP_ALREADY_OPENED`)
- Expired open → `SNAP_EXPIRED`
- Worker soft-deletes snap rows + marks media deleted
- Open grants ~2 minute media download grace; not a physical anti-screenshot guarantee

**Documented non-guarantees:** screenshots, external cameras, compromised endpoints, already-copied plaintext.

## Sentinel

`QUEPII_PRIVATE_MEDIA_SENTINEL_12345` must not appear in API responses, DB ciphertext columns as plaintext, or logs.
