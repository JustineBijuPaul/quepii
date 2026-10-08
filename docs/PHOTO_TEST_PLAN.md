# Photo test plan

Passed here:

- JPEG APP1 strip removes `QUEPII_PHOTO_E2EE_SENTINEL_2026` from a crafted file.
- `encryptMedia` hides that marker, rejects a wrong key, and rejects a flipped byte.
- Web and mobile typecheck.

Not run: live upload, object-storage inspection, offline reopen, camera permission on a device, multiple photos, iOS, accessibility audit.
