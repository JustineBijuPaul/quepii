# Module 47 — Reliability & Failure-State UX

**Status:** IMPLEMENTED (shared components + chat wiring)  
**Updated:** 2026-10-02

## Global state model

`AsyncUiState` in `apps/web/src/lib/user-facing-error.ts`:

`idle | loading | success | empty | offline | retrying | failed | unauthorized | forbidden | expired | conflict | rate_limited | server_error`

## Shared UI

`AsyncStateView` + `OfflineBanner` (`apps/web/src/components/AsyncStateView.tsx`):

- Accessible `role="alert"|"status"` + `aria-live`
- Retry button for failed / offline / server / rate-limit
- Consistent empty/offline copy

## Chat integration

- Offline banner while composing remains enabled
- Delivery labels: Sending / Offline · queued / Retrying / Failed / Sent / Delivered / Read
- Failed → “Try again” → `requeueFailed` + flush
- Technical errors mapped via `userFacingMessage` (no Axios/ECONNRESET/503 text)

## Auth expiry

API client `onUnauthorized` clears session and redirects to `/auth` (existing). Outbox pauses on AUTH classification during flush.

## Remaining

- Not every secondary screen (settings/devices) uses `AsyncStateView` yet — chat + helpers are the reference.
- Full Playwright matrix (SUCCESS/EMPTY/OFFLINE/…) not added; unit coverage for copy/classification exists.
