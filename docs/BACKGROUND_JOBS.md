# Quepii — Background Jobs (Module 30)

**Updated:** 2026-10-01

## Architecture

```text
API / WebSocket
      │
      ├─ Redis push:outbox (immediate enqueue, async drain)
      └─ PostgreSQL deletion_jobs / snap+media expiry rows
               │
               ▼
         apps/worker (30s tick)
               ├── expireSnaps
               ├── garbageCollectDeletedMedia
               ├── expireStaleCalls
               ├── processPushOutbox
               ├── processDeletionJobs (SKIP LOCKED)
               └── cleanupRevokedDeviceTokens
```

Single worker loop — no second queue system. Jobs operate on **IDs and ciphertext object keys**, never plaintext.

## Job types

| Job | Trigger | Idempotency |
| --- | ------- | ----------- |
| Snap expiry | `snaps.expires_at < now()` | Soft-delete + media delete; repeat safe |
| Media expiry GC | `media_objects.expires_at` | Soft-delete then physical delete |
| Media GC | Soft-deleted objects | Tombstone `object_key = deleted/<id>` |
| Call miss | Ringing > 60s | Status transition to `missed` |
| Push drain | Redis list | Drop malformed / sentinel; acknowledge |
| Account deletion | `deletion_jobs` | SKIP LOCKED claim; max attempts → failed |
| Stale pending uploads | `pending` > 24h | Soft-fail then GC (conservative) |
| Push token cleanup | Revoked devices | Set `revoked_at` |

## Deletion job states

```text
pending → running → completed
                 ↘ pending (retry, +30s)
                 ↘ failed (dead-letter after max attempts)
```

Stale `running` jobs older than 10 minutes are reclaimable. Concurrent workers use `FOR UPDATE SKIP LOCKED`.

## Retry policy

- Max attempts: 5
- Backoff: exponential (`2^attempts` seconds) + jitter (0–9s), capped at 300s
- Pending jobs only claimed when `scheduled_at <= now()`
- Permanent / max attempts → `failed` with truncated error string (no secrets)

## Push outbox security

Payloads must remain metadata-only. Worker rejects items containing sentinel markers:

- `QUEPII_PRIVATE`
- `QUEPII_STORAGE_PRIVATE`
- `QUEPII_LOCAL_PRIVATE`

Production adapters (FCM/APNs/Web Push) plug into `processPushOutbox` without adding plaintext.

## Snap expiration flow

```text
AVAILABLE → expires_at elapsed → worker sets deleted_at
  → media soft-delete → object storage delete → tombstone key
```

Open path uses atomic DB updates so concurrent open vs expire remains consistent.

## Monitoring

Worker emits structured JSON logs (`event`, counts). API metrics expose `push_outbox_depth`. Ops should alert on:

- Queue depth growth
- Repeated `deletion_retry` / `deletion_dead_letter`
- `tick_failed`

## Failure modes

| Failure | Behavior |
| ------- | -------- |
| Worker crash mid-deletion | Stale running reclaim → retry |
| Object already gone | Delete treated as success |
| Redis down | Push drain skips; tick logs failure |
| DB down | Tick fails; next interval retries |

## Tests

Security suites cover snap expire authorization, media GC path via soft-delete, E2EE sentinel absence in outbox. Worker concurrency relies on SKIP LOCKED semantics verified by schema + code review.
