# Snap state

Server fields, not a pile of client booleans:

- `snaps.opened_at` null: available
- `opened_at` set and `view_once`: consumed; a later open returns `SNAP_ALREADY_OPENED` (409)
- `expires_at` in the past: `SNAP_EXPIRED` (410) and the row is soft-deleted
- concurrent opens take `FOR UPDATE`; one request wins

Client viewer phases are `opening`, `ready`, `expired`, and `failed`. They follow the server response. They do not decide whether a second open is allowed.
