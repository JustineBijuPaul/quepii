# Video offline behavior

After Send, ciphertext is durable before the network call. Flush runs when the app is open and online. This was not tested with the network off or after a process kill. A crash before Send drops the preview. A crash after the outbox write can retry the full upload.
