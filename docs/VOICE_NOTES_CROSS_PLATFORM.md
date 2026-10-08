# Voice notes cross-platform

| Path | Status |
|------|--------|
| Web → Web | NOT VERIFIED live |
| Android → Web / Web → Android | NOT VERIFIED live. Code on both sides uses the same `encryptMedia` and envelope fields (`media_id`, `media_key`, `nonce`, `mime`, `duration_seconds`). |
| iOS | Same Expo recorder code as Android. No iOS device was used. NOT VERIFIED. |

Web playback expects `audio/webm` or `audio/m4a` in the envelope mime. Whether every phone browser can decode an M4A note from Android was not tested.
