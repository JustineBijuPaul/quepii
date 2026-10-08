# Video messaging architecture

```text
Picker or camera
 → local preview (object URL or in-memory bytes)
 → container check and size/duration caps
 → AES-256-GCM of the whole file on the device
 → ciphertext on the existing message outbox
 → upload, then the session envelope
 → recipient decrypts in the existing viewer and plays it
```

Web keeps large ciphertext in an IndexedDB blob store (`cipher-blobs`). Mobile keeps a ciphertext file. The media key stays in the session envelope. The server does not transcode.
