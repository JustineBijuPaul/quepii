# Quepii — Performance & Reliability (Module 32)

**Updated:** 2026-10-01

## Resource limits (application)

| Limit | Value | Where |
| ----- | ----- | ----- |
| JSON/body | 105 MiB | Fastify `bodyLimit` (ciphertext media) |
| Media encrypted_size | ≤ 100 MiB | Zod `createMediaUploadSchema` |
| Sync page size | ≤ 100 | `syncMessages` clamp |
| Global rate limit | env `RATE_LIMIT_*` | `@fastify/rate-limit` |
| Auth rate limit | env `AUTH_RATE_LIMIT_*` | Auth routes |
| WS event rate | per-user Redis | `ws/routes.ts` |
| Redis maxmemory (local) | 256mb LRU | `docker-compose.yml` |
| Worker tick | 30s | `apps/worker` |
| Deletion retries | 5; backoff ≤ 300s | `job-policy.ts` |

## Measured baseline (local API)

Command:

```bash
pnpm perf:baseline
# PERF_ITER=30 node scripts/perf/baseline.mjs http://localhost:3001
```

**Evidence** (2026-10-01, local `localhost:3001`, 30 iterations):

| Journey | P50 (ms) | P95 (ms) | P99 (ms) | Error rate |
| ------- | -------: | -------: | -------: | ---------: |
| GET `/health` | 0.68 | 2.59 | 45.5 | 0 |
| GET `/v1/ready` | 1.07 | 2.09 | 8.94 | 0 |
| GET `/v1/health/metrics` | 1.00 | 1.31 | 1.92 | 0 |

Raw JSON: `.perf/baseline-*.json`

**Not measured (requires dedicated load env — UNKNOWN):**

- Authenticated message send/sync P95 under concurrency
- WebSocket 1k–10k connections
- Media upload/download on slow networks
- Reconnect storms at scale

## Failure modes & graceful degradation

| Dependency | Behavior |
| ---------- | -------- |
| PostgreSQL down | `/ready` → 503; writes fail closed |
| Redis down | `/ready` → 503; presence/push/WS fan-out degraded; ciphertext in PG remains SoT |
| Object storage down | Media upload/download fails; messaging of non-media continues |
| Push provider down | Outbox grows; messages still sync via API/WS |
| Worker crash | Deletion jobs reclaim after stale running window |
| Device revoked | API/WS fail closed |

Presence/push outages must not decrypt or drop durable ciphertext.

## Reconnect guidance

Clients should use exponential backoff + jitter for WS reconnects. Server rate-limits WS events. Horizontal scale uses Redis fan-out (`quepii:ws:fanout`) — sticky sessions not required for routing.

## Indexes

Existing migrations include indexes for sessions, messages by conversation/cursor, snaps expiry, media owner/expiry, security_events, deletion_jobs. Add new indexes only from measured slow queries (Module 32 follow-up under load).
