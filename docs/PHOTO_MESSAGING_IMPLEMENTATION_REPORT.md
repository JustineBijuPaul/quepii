# Photo messaging — implementation report

**Updated:** 2026-10-09  
**Status:** PARTIAL  
**Product go-live:** NOT READY. This report covers photos only. See `docs/PRODUCTION_READINESS_MASTER_AUDIT.md`.

Photos already used `encryptMedia` (AES-256-GCM) before upload. This pass adds a local preview, browser resize to 2048px JPEG, JPEG EXIF removal, and the same message outbox used by voice notes. The server still stores ciphertext only. No server thumbnail, OCR, or resize was added.

Web: choose a photo or Take photo, see it immediately, Send queues the ciphertext and shows it in the thread from memory. Cancel drops the preview. Non-image files still upload through the older path.

Android: library and camera both land on the same preview, then Send strips JPEG APP1 and queues a ciphertext file. The APK must be reinstalled for that path.

Not verified: a real photo on the live site, iOS, offline restart, crash recovery, couple isolation against a second account, object-storage download of a stored photo, and cross-platform display.

```text
PHOTO MESSAGING:
PARTIAL

PHOTO SELECTION:
PARTIAL

CAMERA:
PARTIAL

LOCAL PROCESSING:
PARTIAL

EXIF PRIVACY:
PARTIAL

E2EE:
PARTIAL

PLAINTEXT SERVER EXPOSURE:
NONE

ENCRYPTED STORAGE:
PARTIAL

OUTBOX:
PARTIAL

OFFLINE:
PARTIAL

UPLOAD:
PARTIAL

DOWNLOAD:
PARTIAL

DECRYPTION:
PARTIAL

PHOTO VIEWER:
PARTIAL

WEB:
PARTIAL

ANDROID:
PARTIAL

iOS:
NOT VERIFIED

CROSS-PLATFORM:
NOT VERIFIED

MULTIPLE PHOTOS:
NOT VERIFIED

RETRY:
PARTIAL

SYNC:
PARTIAL

SECURITY TESTS:
PARTIAL

E2EE SENTINEL:
PASS

TAMPER TEST:
PASS

OFFLINE TEST:
FAIL

CRASH RECOVERY:
PARTIAL

PERFORMANCE:
NOT VERIFIED

ACCESSIBILITY:
PARTIAL

CRITICAL ISSUES:
0

P0:
0

P1:
1

P2:
3

NOT VERIFIED:
7

FINAL PHOTO MESSAGING STATUS:
READY WITH CONDITIONS
```

P1: no live phone-to-web photo was completed.  
P2: one photo at a time, no crop tool, no resumable upload.  
Not verified: iOS, multiple photos, offline restart, crash matrix, performance, live storage inspection, cross-platform matrix.
