# Snap ephemeral lifecycle

Default availability is `SNAP_DEFAULT_TTL_SECONDS` (86400) from create, unless the client sends a future `expires_at`.

Opening a view-once Snap sets `media_objects.expires_at` to two minutes later so the ciphertext download window is short. The worker `expireSnaps` soft-deletes snaps whose `expires_at` has passed and deletes the ciphertext object.

The on-screen countdown is eight seconds and is only for the person watching. Closing the viewer, or waiting eight seconds, does not by itself expire the file. The server open record does.
