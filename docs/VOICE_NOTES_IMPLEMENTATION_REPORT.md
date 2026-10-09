# Voice notes — implementation report

**Updated:** 2026-10-09  
**Status:** PARTIAL  
**Product go-live:** NOT READY. This report covers voice notes only. See `docs/PRODUCTION_READINESS_MASTER_AUDIT.md`.

## What exists

Recording, local AES-256-GCM (`encryptMedia`), ciphertext upload, and an E2EE message envelope already existed on web and mobile. This pass makes the send path match that pipeline without a second outbox:

1. Stop ends the recording and shows the note immediately.
2. The audio is validated (container bytes, 10 MB, 3 minutes) and encrypted on the device.
3. The ciphertext is stored on the existing message outbox until upload and send succeed.
4. The recipient downloads ciphertext and decrypts locally before playback.
5. Push copy for a voice note is “New voice message”, with no transcript. That API change is in source; the running API serves it only after that image is deployed.

Web uses `audio/webm` (Opus when the browser offers it). Mobile recording uses the Expo high-quality preset and is labeled `audio/m4a`. The server never decodes the audio.

## What was not verified

- A live microphone recording in this browser session.
- Android or iOS device playback.
- Offline airplane-mode restart, crash at each percent, and auth refresh during upload on a device.
- Object storage, Postgres, Redis, and logs for a real uploaded voice file in this session. The unit sentinel checks that `encryptMedia` ciphertext does not contain `QUEPII_VOICE_E2EE_SENTINEL_2026`, and that a wrong key or flipped byte fails closed.
- Hold-to-record and swipe-to-cancel. Web and Android use Record / Stop / Cancel.
- iOS as a tested target.

## Status

```text
VOICE NOTES:
PARTIAL

RECORDING:
PARTIAL

MICROPHONE PERMISSIONS:
PARTIAL

AUDIO ENCODING:
PARTIAL

E2EE:
PARTIAL

PLAINTEXT SERVER EXPOSURE:
NONE

ENCRYPTED MEDIA STORAGE:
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

PLAYBACK:
PARTIAL

WEB:
PARTIAL

ANDROID:
PARTIAL

iOS:
NOT VERIFIED

CROSS-PLATFORM:
NOT VERIFIED

SECURITY TESTS:
PARTIAL

E2EE SENTINEL:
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
6

FINAL VOICE NOTE STATUS:
READY WITH CONDITIONS
```

P1: phone and web have not been shown to exchange a voice note on the live deployment in this session.  
P2: no hold gesture, no resumable upload, playback speed and labels are web-only.  
Not verified: iOS, cross-platform matrix, offline restart, crash matrix, performance, live storage sentinel.
