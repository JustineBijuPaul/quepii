# Quepii notifications implementation report

**Updated:** 2026-10-09  
**Product go-live:** NOT READY. See `docs/PRODUCTION_READINESS_MASTER_AUDIT.md`.

The existing outbox, preference check, dedup, and provider adapters stay the canonical system. This pass stops Web Push and Expo tokens from being sent as FCM, strips any non-generic body before a provider send, and shows a generic browser notice when the chat tab is hidden.

```text
QUEPII NOTIFICATIONS IMPLEMENTATION REPORT

BACKEND:
PARTIAL

FCM:
PARTIAL

APNs:
PARTIAL

WEB PUSH:
PARTIAL

ANDROID:
PARTIAL

iOS:
NOT VERIFIED

WEB:
PARTIAL

NOTIFICATION CENTER:
NOT IMPLEMENTED

PREFERENCES:
PARTIAL

DEVICE REGISTRATION:
IMPLEMENTED

DEVICE REVOCATION:
PARTIAL

DEEP LINKS:
PARTIAL

MULTI-DEVICE:
PARTIAL

RELIABILITY:
PARTIAL

E2EE PRIVACY:
PASS

SECURITY:
PARTIAL

ACCESSIBILITY:
PARTIAL

PERFORMANCE:
NOT VERIFIED

AUTOMATED TESTS:
PARTIAL

REAL DEVICE TESTING:
NOT VERIFIED

REAL PROVIDER TESTING:
NOT VERIFIED

P0 ISSUES:
0

P1 ISSUES:
1

P2 ISSUES:
3

NOT VERIFIED:
8

FINAL STATUS:
READY WITH CONDITIONS
```

P1: the live server does not run the push worker, and FCM, APNs, and Web Push credentials are not configured, so a locked phone does not get an OS notification from this deployment.

P2: no in-app notification history, photo and video pushes stay “New message”, APNs JWT minting is not in the adapter.

Issue: worker not in OCI compose. Platform: all. Component: `docker-compose.oci.yml`. Impact: outbox jobs are not delivered. Root cause: the lean VM stack omits the worker. Required fix: run `apps/worker` with provider secrets. Status: open. Evidence: compose services are postgres, redis, api, and web.
