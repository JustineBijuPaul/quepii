# Module 61 — Web Couple Connection

**Status:** PARTIAL (create/redeem/cancel/disconnect/QR/deep-link IMPLEMENTED; reject endpoint N/A)  
**Updated:** 2026-10-02

## Audit findings

Create/redeem/QR/`?token=` existed. Missing cancel API/UI, disconnect UI, `/connect/:token`, richer states.

## Implementation

- UI states: LOADING / NO_PARTNER / INVITE_CREATED / CONNECTED / ERROR
- `POST /v1/connection/invite/cancel` + client `cancelInvite()`
- Disconnect confirmation → `api.disconnect()`
- `/connect/[token]` → preserve invite → auth if needed → `/connect?token=`
- Unauthenticated `/connect?token=` → auth with safe `next`

## One-partner invariant

Server transactional redeem unchanged. Client does not invent partner IDs.

## Remaining

- Explicit reject-of-received-invite (product has no pending-received invite inbox yet)
- Web E2E race coverage (backend already has concurrency tests)
