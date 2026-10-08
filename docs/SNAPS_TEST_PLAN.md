# Snap test plan

Automated in this change:

- Crypto sentinel, wrong key, and tamper for `QUEPII_SNAP_E2EE_SENTINEL_2026`.
- Existing API test for couple denial, concurrent open, and replay. A download-before-open check was added and not executed here.

Not run:

- Live sentinel through HTTP, WebSocket, Postgres, Redis, and object storage.
- Offline kill and reopen.
- Two browsers opening one Snap at once against production.
- iOS, screenshot blocking on a device, push on a lock screen.
