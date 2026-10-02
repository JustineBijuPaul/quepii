# Module 58 — Mobile Device Management

**Status:** PARTIAL (mobile UI + revoke wiring IMPLEMENTED; device E2E NOT VERIFIED)  
**Updated:** 2026-10-02

## Purpose

Let users see signed-in devices, identify THIS DEVICE, and revoke others (or sign out here) with server-authoritative invalidation.

## Audit findings

| Area | Before | After |
|------|--------|-------|
| Device DB / APIs | IMPLEMENTED | reused |
| Web devices page | IMPLEMENTED | improved UX |
| Mobile devices UI | NOT_IMPLEMENTED | `app/devices.tsx` |
| Logout API from clients | NOT_IMPLEMENTED | `api.logout()` |
| Remote revoke client wipe | PARTIAL | clear on DEVICE/SESSION_REVOKED |

## Architecture

```text
Settings → Manage devices → GET /v1/devices
Revoke → POST /v1/devices/:id/revoke → sessions + push tokens invalidated
Current device revoke → clearLocalClientState → /auth
```

## E2EE on revoke

Server rejects prekeys/messages for revoked devices. Client wipes local keys/outbox on unauthorized/revoked. Private keys never leave the device.

## Tests

Backend: `devices-e2ee.test.ts`. Mobile: storage inventory; UI device E2E NOT VERIFIED.

## Remaining

- Physical-device E2E for revoke + push isolation
- Security events list UI (optional)
