# Web session refresh

1. `SessionKeepAlive` schedules one timer for 60 seconds before the access token `exp`.
2. Refresh takes a Web Lock named `quepii-refresh` so two tabs do not rotate the cookie together.
3. The request is `POST /v1/auth/refresh` with credentials. The body is empty when the cookie is present.
4. The API rotates the hash, returns a new 15-minute access token, and sets a new cookie.
5. Other tabs receive the access token on `BroadcastChannel` `quepii-auth`.
6. The chat socket closes and reconnects with the new access token.
7. If the access token is already valid for more than 90 seconds, the locked refresh does not call the network.

A replay of a rotated refresh token revokes that session. There is no grace replay that issues a second copy of the same secret.
