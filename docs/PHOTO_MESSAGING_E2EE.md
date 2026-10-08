# Photo E2EE

`encryptMedia` is the only photo cipher. A unit test encrypts `QUEPII_PHOTO_E2EE_SENTINEL_2026` and checks the ciphertext does not contain that string. A wrong key throws. Flipping a ciphertext byte throws. Those tests do not upload a photo to the live object store.
