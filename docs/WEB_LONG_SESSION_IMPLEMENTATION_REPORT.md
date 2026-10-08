# Web long-session implementation report

**Date:** 2026-10-08

## What changed

The refresh secret is no longer required in `sessionStorage`. Login and refresh set an HttpOnly cookie. The access token stays short-lived (15 minutes) and is renewed by one timer plus a cross-tab lock. Idle sessions die after 14 days. The absolute session end stays 30 days and does not move forward on refresh. Encryption keys stay in IndexedDB across reload, restart, token refresh, and sign-out. Revoking the device still deletes them.

## Verified

- Idle helper unit test passes.
- Existing refresh rotation and reuse revocation in `refreshSession` were left in place.

## Not verified

- A real browser restart on the production site in this pass.
- Replay of a stolen cookie against production.
- Safari and Firefox.

## Limits

- Private keys in IndexedDB are still readable by script on this origin. They are not wrapped by a non-exportable CryptoKey.
- Sign-out keeps keys so the browser stays the same device. That is intentional. Revoke is the control that removes them.
- An already-open tab that only has the old sessionStorage refresh token can still refresh once; after that the cookie is the copy that survives restart.
