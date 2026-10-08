# Video media security

The object store receives ciphertext only. Downloads stay on the authenticated media route. Push text is still “New message”; the video is inside the encrypted envelope, so the push body cannot name the clip.

No plaintext thumbnail is uploaded. Filename and GPS are not copied into the envelope. The envelope carries mime, duration, media id, and the media key.
