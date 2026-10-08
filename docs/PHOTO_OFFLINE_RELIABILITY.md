# Photo offline behavior

After Send, the ciphertext is on the message outbox before the network call. Web keeps it in IndexedDB. Mobile keeps a ciphertext file and the key in the keystore-backed outbox. Flush uploads when the app is open and online.

This was not run with the network off or after a process kill. A crash before Send drops the preview. A crash after the outbox write can retry.
