# Snap architecture

A Snap is a view-once media message, not a normal photo or video.

```text
Capture or pick
 → local preview
 → local AES-256-GCM (encryptMedia)
 → existing message outbox
 → ciphertext upload
 → message_type snap
 → POST /v1/snaps
 → recipient Open Snap
 → POST /v1/snaps/:id/open (one winner)
 → ciphertext download
 → local decrypt
 → 8 second viewer
 → server refuses a second open
```

There is no separate Snap outbox. Photo and video Snaps use `pending_media.kind = "snap"` on the same queue as other media.

The backend stores ciphertext only. The media key and nonce stay inside the session envelope.
