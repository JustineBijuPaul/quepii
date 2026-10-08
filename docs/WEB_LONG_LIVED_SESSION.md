# Web long-lived session

The browser is a device. Closing it does not end that device.

```text
Access token   15 minutes   sessionStorage (this tab)
Refresh cookie 30 days absolute, 14 days idle   HttpOnly; not readable by script
E2EE keys      until this device is revoked     IndexedDB
```

`ACCESS_TOKEN_TTL_SECONDS` defaults to 900. `REFRESH_TOKEN_TTL_SECONDS` defaults to 2592000 and is not extended on refresh. `SESSION_IDLE_TTL_SECONDS` defaults to 1209600. A refresh after 14 days without use revokes that session.

The access token is never given a multi-year lifetime.
