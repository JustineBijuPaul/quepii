# Device registration

`POST /v1/notifications/devices` stores the token on the authenticated device and revokes that device’s previous tokens. The client cannot register a token for another user’s device.

Logout can call `DELETE /v1/notifications/devices`. Revoking a device in the devices module also revokes its push rows.

Provider names in the database are `fcm`, `apns`, and `web_push`. `web_push` now maps to the Web Push adapter instead of FCM.
