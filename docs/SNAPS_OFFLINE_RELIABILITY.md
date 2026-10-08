# Snap offline behavior

A Snap is queued on the existing outbox as encrypted bytes (web IndexedDB blob store for large video ciphertext, mobile ciphertext file). Flush uploads once the network returns, then calls `createSnap`.

This session did not kill the app, wait offline, and confirm a single upload. That remains not verified. If upload succeeds and message send fails, a second flush can create another ciphertext object. That orphan is the same gap as other media.
