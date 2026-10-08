# Video download and playback

Playback is a full download of the ciphertext, then AES-GCM decrypt, then a local blob URL. That is not encrypted streaming. The web viewer already exposes play, pause, and the browser seek bar. The sender can play the local preview before upload finishes. The recipient waits until decrypt succeeds.
