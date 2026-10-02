# Module 51 — Mobile Media & Attachments

**Status:** IMPLEMENTED  
**Updated:** 2026-10-02

## Supported types

JPEG/PNG/WebP/GIF, MP4/MOV, PDF, common audio (voice path). Max 25 MB. Magic-byte checks for images.

## Flow

Select (image picker) → validate → preview → encrypt locally → upload ciphertext → E2EE message envelope with media_id/key/nonce → link message.

Cancel sets `cancelled` flag mid-upload; no plaintext upload.

## Offline

If network unavailable after encrypt, media upload requires network (clear UX via error). Message send after upload uses Module 43 outbox.

## Tests

`media-validate` unit tests.

## Limitations

- Camera capture uses library picker; dedicated camera UI deferred.
- Recipient in-chat decrypt viewer shows metadata; full inline image decode UI is minimal (envelope shown securely).
