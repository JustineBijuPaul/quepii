# Web device lifecycle

The browser is a `web` device row created at login from the IndexedDB identity key.

```text
ACTIVE
  refresh cookie valid, device status active
SUSPENDED
  not a separate status; an idle session is revoked instead
REVOKED
  devices.status = revoked, sessions revoked, websocket closed
CRYPTOGRAPHIC CLEANUP
  this browser deletes IndexedDB keys only when this device is revoked
  or the key is bound to a different account
```

Last seen updates on login. The Devices page lists the browser and can revoke it.
