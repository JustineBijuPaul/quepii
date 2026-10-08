# Video caching

The sender preview is a blob URL in memory. Web ciphertext waits in IndexedDB until upload, then that blob is deleted. The viewer revokes its decrypted URL on close. Videos are not saved to the gallery. Logout wipes device keys and the outbox; a decrypted blob URL in a still-open tab is dropped when the viewer closes.
