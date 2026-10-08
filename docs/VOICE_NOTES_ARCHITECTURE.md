# Voice notes architecture

```text
Microphone
 → local container (web: WebM/Opus, mobile: M4A from the Expo preset)
 → validate size, duration, and container bytes
 → AES-256-GCM (encryptMedia) on the device
 → ciphertext parked on the message outbox
 → ciphertext upload
 → session envelope carrying media id, media key, and nonce
 → recipient downloads ciphertext, checks the GCM tag, decrypts, plays
```

There is one outbox. A voice row may include `pending_media` until the upload and the session envelope exist. The server stores the ciphertext object and the sealed message. It does not receive the media key or the audio samples.

Limits already used by the API: 3 minutes, 10 MB encrypted (`MEDIA_MAX_VOICE_BYTES`).
