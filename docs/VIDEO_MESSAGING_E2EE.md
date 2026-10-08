# Video E2EE

`encryptMedia` seals the video bytes. A unit test encrypts `QUEPII_VIDEO_E2EE_SENTINEL_2026` and checks the ciphertext does not contain that string. A wrong key and a flipped byte fail closed. Those tests do not upload a video to object storage.

No second cipher was added. Thumbnails are not uploaded. The sender preview is a local object URL.
