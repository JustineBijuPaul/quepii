# Module 54 — Mobile Snaps

**Status:** IMPLEMENTED (mobile send/open)  
**Updated:** 2026-10-02

## Audit findings

Backend snap lifecycle (create/open/list/expire) was IMPLEMENTED. Mobile lacked send/view UI. Web can send but not open.

## Flow

```text
Gallery (Snap mode)
 → validate image
 → encrypt as kind=snap
 → upload ciphertext
 → E2EE message_type=snap + envelope
 → createSnap(message_id, media_id)
 → recipient Open Snap → openSnap (server) → decrypt in memory → viewer
```

Temporary plaintext uses in-memory data URI only (not written to disk).

## Viewer

`SnapViewer` — opening/ready/expired/failed states; documents screenshot limitations.

## API client

Added `listSnaps`, `deleteSnap`.

## Remaining

- Dedicated camera capture UI; video snaps; web openSnap UX.
- `SNAP_RECEIVED` push dispatch from backend create path (optional).
