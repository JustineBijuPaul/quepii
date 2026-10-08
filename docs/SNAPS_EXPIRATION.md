# Snap expiration

Three clocks:

1. Message availability: `snaps.expires_at`, default 24 hours. Open after that returns 410.
2. View window: eight seconds in the web and mobile viewers. UX only.
3. Storage window after open: media object expiry is moved to two minutes after a successful open. Download after that returns 410.

A client clock cannot reopen an expired Snap. `openSnap` compares `expires_at` to the database clock.
