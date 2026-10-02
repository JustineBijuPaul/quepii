# Cross-Platform Compatibility Matrix

## Messaging / crypto (shared `@quepii/crypto`)

| Direction | Ciphertext | Session keys | Encoding | Status |
| --------- | ---------- | ------------ | -------- | ------ |
| Web encrypt → Web decrypt | yes | shared lib | base64url | IMPLEMENTED (lib + API) |
| Web ↔ Android | yes | shared lib | base64url | CODE IMPLEMENTED; device UI NOT VERIFIED |
| Web ↔ iOS | yes | shared lib | base64url | CODE IMPLEMENTED; device UI NOT VERIFIED |
| Android ↔ iOS | yes | shared lib | base64url | CODE IMPLEMENTED; device UI NOT VERIFIED |

## Media / voice

| Direction | Encrypt/upload | Download/decrypt | Status |
| --------- | -------------- | ---------------- | ------ |
| API media path | IMPLEMENTED | IMPLEMENTED | security tests |
| Web → mobile render | CODE path | — | NOT VERIFIED on devices |
| Voice codec matrix | PARTIAL | — | mime checks; device playback NOT VERIFIED |

## Calling

| Pair | Signaling | TURN creds | Media | Status |
| ---- | --------- | ---------- | ----- | ------ |
| Web ↔ Web | CODE | API test | — | NOT VERIFIED (media) |
| Web ↔ Android/iOS | CODE | API test | — | NOT VERIFIED |
| Android ↔ iOS | CODE | API test | — | NOT VERIFIED |

WebRTC transport encryption ≠ application-level E2EE calling. Do not claim E2EE calls.
