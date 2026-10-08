# Voice notes offline

If the network is down, flush leaves the outbox row queued. Web stores the ciphertext in IndexedDB on that row. Mobile stores it in a file under the app documents directory and keeps only the path and media key in the keystore-backed outbox. When the app is open and the network returns, the existing flush uploads ciphertext, seals the session envelope, sends the message, and links the media id.

This path is implemented and typechecked. It was not executed with the network disabled, an app kill, or a browser restart in this session. A crash during recording drops the unfinished take. A crash after the ciphertext is queued can resume. A crash mid-upload retries the upload; the message id stays the same.
