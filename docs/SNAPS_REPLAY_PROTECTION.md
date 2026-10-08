# Snap replay protection

`openSnap` locks the snap row and refuses a second view-once open (`SNAP_ALREADY_OPENED`).

Ciphertext download for a non-owner is allowed only when that device is `opened_by_device_id` and the snap is not expired. A partner on the same couple cannot download the file before open. Another device cannot reuse the first device's open.

The API test `snap create/open race/replay/expire authorization` covers the race and the replay. The download-before-open assertion was added in this change and has not been run against a live database in this session.
