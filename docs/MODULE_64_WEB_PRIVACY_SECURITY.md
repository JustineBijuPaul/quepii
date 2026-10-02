# Module 64 — Web Privacy & Security UX

**Status:** PARTIAL  
**Updated:** 2026-10-02

## Purpose

Visible privacy/security behavior: settings, devices, session end, tab hide, XSS/URL safety, CSP.

## Audit findings

PrivacyShield, CSP, SafeLinkCard, devices revoke already strong. Gaps: session-ended screen, settings guidance.

## Implementation

- `SessionEnded` screen on revoke/expiry redirect (`/auth?ended=1`)
- Settings copy for sessionStorage/IndexedDB + devices link
- Existing PrivacyShield blur on tab hide + app lock
- Notification privacy prefs unchanged (generic/hidden/full)

## Remaining

- HttpOnly cookie sessions; Web Push UI; clipboard auto-clear for invites.
