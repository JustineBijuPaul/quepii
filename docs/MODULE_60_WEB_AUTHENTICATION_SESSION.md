# Module 60 — Web Authentication & Session UX

**Status:** PARTIAL (core flows IMPLEMENTED; multi-tab/browser E2E NOT VERIFIED)  
**Updated:** 2026-10-02

## Audit findings

Login/register existed; no coordinated refresh, no API logout, no auth state machine, invite deep-link not preserved across auth.

## Implementation

- Auth state machine: `auth-state.ts` (`BOOTING`…`SESSION_REVOKED`)
- Bootstrap restore: `bootstrap.ts` (refresh if access missing)
- `QuepiiClient` single-flight `refreshAccessToken` + DEVICE/SESSION_REVOKED → wipe
- `api.logout()` before local wipe
- Invite preserve via `quepii_pending_invite` + safe `next` path
- Duplicate-submit prevented with `loading` guard

## Storage note

Access/refresh remain in `sessionStorage` (threat-model: XSS risk; HttpOnly cookie migration documented as follow-up).

## Tests

`auth-state.test.ts` — transitions + safePostAuthPath.

## Remaining

- HttpOnly cookie session
- Multi-tab BroadcastChannel sync
- Web E2E for revoke/expiry
