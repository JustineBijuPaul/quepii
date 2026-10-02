# Module 66 — Push Worker & Provider Adapters

**Status:** PARTIAL (adapters implemented; live provider delivery NOT VERIFIED without credentials)  
**Updated:** 2026-10-02

## Architecture

```text
notifyUserDevices → Redis push:outbox (token + opaque payload)
 → worker deliverPush → FCM / APNs / Expo / WebPush gateway
 → retry zset / deadletter / revoke invalid tokens
```

## Adapters

| Provider | Env | Behavior |
|----------|-----|----------|
| FCM | `FCM_SERVER_KEY` | Legacy HTTP API |
| APNs | `APNS_AUTH_TOKEN`, `APNS_HOST`, `APNS_TOPIC` | HTTP/2 push |
| Expo | (none) | Expo push API (mobile tokens) |
| Web Push | `WEB_PUSH_GATEWAY_URL`, `VAPID_PUBLIC_KEY` | Ops gateway |

Without credentials: non-permanent failure → retry; never drop silently forever without DLQ after max attempts.

## Idempotency

`push:dedupe:{event_id}` Redis SET NX (24h) prevents duplicate enqueue for the same type/resource/device.

## Privacy

Payloads remain type + ids + generic title/body. Message plaintext never included.

## Remaining

- Live FCM/APNs E2E with production credentials
- Full VAPID web-push library (gateway abstraction used)
- APNs JWT mint from .p8 in-process
