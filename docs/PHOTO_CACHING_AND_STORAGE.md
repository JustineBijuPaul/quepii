# Photo caching

The sender's preview is a blob URL in memory, revoked on cancel. After send it stays in a memory map so the bubble can show it. It is not written to localStorage. IndexedDB holds ciphertext for the outbox and the sealed plaintext envelope (media id and key), not the image bytes.

The viewer creates a blob URL after decrypt and revokes it on close. Received photos are not saved to the gallery.
