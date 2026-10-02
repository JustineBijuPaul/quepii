# Module 63 — Web Media & Voice UX

**Status:** PARTIAL  
**Updated:** 2026-10-02

## Purpose

Production-quality web media attachments and voice notes using the existing encrypt→upload→outbox pipeline.

## Audit findings

| Area | Before | After |
|------|--------|-------|
| Encrypt-before-upload | IMPLEMENTED | reused + progress/cancel |
| Magic-byte validation | NOT_IMPLEMENTED | `media-validate.ts` |
| Drag/drop | NOT_IMPLEMENTED | chat drop zone |
| Media viewer/decrypt | NOT_IMPLEMENTED | `MediaViewer` |
| Voice UX | PARTIAL (2.5s auto) | preview/discard/send |
| Playback | NOT_IMPLEMENTED | viewer `<audio>`/`<video>` |

## Architecture

```text
File/drop/record → validate → encrypt locally → upload ciphertext → E2EE envelope → outbox
Recipient → download ciphertext → decrypt → blob URL (revoked on close)
```

## Remaining

- Browser E2E matrix; large-file streaming; dedicated camera capture UI.
