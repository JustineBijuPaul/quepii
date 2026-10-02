# Module 52 — Mobile Voice Notes

**Status:** IMPLEMENTED  
**Updated:** 2026-10-02

## Recorder

`expo-av` `Audio.Recording` with permission explanation states (denied / permanently denied).

States: IDLE → RECORDING → (cancel | send) → ENCRYPTING → UPLOADING → SENT / FAILED.

## Security

Raw recording URI deleted after read (`FileSystem.deleteAsync`). Encrypt before upload via Module 51 media path (`voice_note` kind). Duration included in E2EE envelope JSON.

## Playback

Inbound voice notes render as encrypted media cards with duration when present. Full waveform/seek player deferred; decrypt path available via `downloadAndDecryptMedia`.

## Tests

MIME validation covers voice types; recorder requires device.

## Limitations

- No pause-during-record (expo preset single-shot).
- Advanced waveform UI NOT IMPLEMENTED.
