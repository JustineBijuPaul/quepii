# Notification events

`notifyUserDevices` accepts `NEW_MESSAGE`, `CALL_INCOMING`, `CALL_MISSED`, `SNAP_RECEIVED`, `SECURITY_ALERT`, and `DEVICE_LOGIN`.

The queued record has type, conversation id, message id, call id, and event id. It does not have message text, media bytes, or keys.

Dedup key is `push:dedupe:{hash}` for 24 hours, built from type, message or call id, device id, and conversation id.
