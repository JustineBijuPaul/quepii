# Photo messaging architecture

```text
Picker or camera
 → local preview (object URL or in-memory bytes)
 → validate magic bytes and size (images capped at 20 MB)
 → web: draw to a canvas, longest edge 2048, JPEG
 → strip JPEG APP1
 → AES-256-GCM on the device
 → ciphertext on the existing message outbox
 → upload ciphertext, then seal the session envelope
 → recipient downloads ciphertext and decrypts in the existing viewer
```

One outbox. A photo row uses `pending_media.kind = "image"`. The media key stays inside the session envelope.
