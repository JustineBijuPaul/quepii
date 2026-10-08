# Web session test plan

Automated in this change:

- `sessionIdleExpired` inside and past the idle window (`session-policy.test.ts`)

Not automated here:

- browser close and reopen
- two-tab refresh race on a live browser
- refresh replay against Postgres
- WebSocket reconnect after refresh
- Firefox, Safari, and Edge
- clock jump for the 14-day idle cutoff

Manual check:

1. Sign in on the website.
2. Reload. Chat should still be open.
3. Close the browser, open Quepii again. It should restore without the password.
4. Send a message. It should still encrypt.
5. Sign out. The password page returns. Signing in again should reuse this browser device.
6. Revoke this browser under Devices. Refresh should not restore the old session.
