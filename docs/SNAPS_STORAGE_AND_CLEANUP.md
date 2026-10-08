# Snap storage and cleanup

Encrypted media lives in private object storage under `media_objects.object_key`. The worker deletes ciphertext after snap expiry.

Web decrypted playback uses a blob URL that is revoked when the viewer closes. Mobile uses an in-memory data URI. Sender previews stay in a memory map until the page or app is closed.

Logout wiping of those memory previews follows the existing session clear for keys. A dedicated sweep of every temporary Snap file after logout was not re-tested here.
