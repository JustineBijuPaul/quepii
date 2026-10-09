# Snap implementation report

**Updated:** 2026-10-09  
**Product go-live:** NOT READY. This report covers snaps only. See `docs/PRODUCTION_READINESS_MASTER_AUDIT.md`.

## What works in code

A Snap is `message_type: snap` with `view_once` inside the encrypted envelope. Photo and video picks encrypt with `encryptMedia` and queue on the existing outbox. After the message is linked, the client calls `createSnap`.

Opening calls `POST /v1/snaps/:id/open`. The row is locked. A second view-once open returns 409. After a successful open, the media object's expiry moves to two minutes. A partner cannot download snap ciphertext until that device is the one that opened it.

Web and Android show the decrypted Snap for eight seconds, then drop the blob URL or data URI. Android asks the OS to block screen capture while the viewer is open. The web page states that a browser cannot stop screenshots.

Push text for a snap message is "New snap".

## What was tested

`packages/crypto` unit tests passed, including the snap sentinel `QUEPII_SNAP_E2EE_SENTINEL_2026`, a wrong key, and a tampered byte. Web, mobile, and API TypeScript checks passed.

The API security test that races two opens was not executed in this session. No Snap was sent on the live site. Object storage, Redis, and logs were not inspected for the sentinel. iOS was not installed.

## Limits

There is no crop, draw, or text editor. Video Snaps are the whole file, not trimmed or transcoded. The eight-second timer is display only. Replay denial is the server open record. Upload is not resumable. A failed send after a successful upload can leave an extra ciphertext object. The Snap camera on Android is still the normal camera; the Snap control is the library picker.

```text
SNAPS:
PARTIAL

SNAP CREATION:
PARTIAL

CAMERA:
PARTIAL

MEDIA SELECTION:
PARTIAL

PHOTO SNAPS:
PARTIAL

VIDEO SNAPS:
PARTIAL

LOCAL PROCESSING:
PARTIAL

LOCAL E2EE:
PARTIAL

PLAINTEXT SERVER EXPOSURE:
NOT VERIFIED

ENCRYPTED STORAGE:
PARTIAL

OUTBOX:
READY

OFFLINE:
NOT VERIFIED

UPLOAD:
PARTIAL

DOWNLOAD:
PARTIAL

OPEN:
PARTIAL

VIEW:
PARTIAL

VIEW TIMER:
PARTIAL

CONSUMPTION:
PARTIAL

EXPIRATION:
PARTIAL

REPLAY PROTECTION:
NOT VERIFIED

CONCURRENT OPEN PROTECTION:
NOT VERIFIED

COUPLE ISOLATION:
NOT VERIFIED

MEDIA AUTHORIZATION:
NOT VERIFIED

DEVICE REVOCATION:
NOT VERIFIED

TAMPER TEST:
PASS

WRONG-KEY TEST:
PASS

E2EE SENTINEL:
PASS

OFFLINE TEST:
NOT VERIFIED

CRASH RECOVERY:
NOT VERIFIED

CLEANUP:
PARTIAL

PUSH PRIVACY:
NOT VERIFIED

SCREEN PRIVACY:
PARTIAL

WEB:
PARTIAL

ANDROID:
PARTIAL

iOS:
NOT VERIFIED

CROSS-PLATFORM:
NOT VERIFIED

PERFORMANCE:
NOT VERIFIED

ACCESSIBILITY:
PARTIAL

SECURITY REGRESSION:
NOT VERIFIED

CRITICAL ISSUES:
0

P0:
0

P1:
1

P2:
4

NOT VERIFIED:
14

FINAL SNAP STATUS:
READY WITH CONDITIONS
```

P1: no live Snap between a phone and the web. P2: no Snap editor, no resumable video upload, web cannot block screenshots, Android Snap capture is the library picker rather than a dedicated camera.
