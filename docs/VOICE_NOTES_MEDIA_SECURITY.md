# Voice note media security

| Item | Rule |
|------|------|
| Codec / container | Web: WebM, Opus when the browser supports `audio/webm;codecs=opus`. Mobile: M4A from the Expo high-quality preset. |
| Sample rate / channels / bitrate | Whatever the platform recorder chooses. Not re-encoded. |
| Max duration | 180 seconds |
| Max encrypted size | 10 MB |
| Server | Ciphertext object, hash, kind, owner, connection. No transcript. |

Container checks: WebM EBML, OggS, MP4 `ftyp`, or MP3/ID3. A mismatched mime is rejected before encryption.

Download still requires an authenticated device on the connection. The signed or proxied content URL does not replace the GCM tag.
