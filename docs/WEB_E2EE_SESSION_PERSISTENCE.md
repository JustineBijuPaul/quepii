# Web E2EE session persistence

Authentication refresh does not call `wipeDeviceKeys`.

These events keep the cryptographic session:

- access-token expiry and refresh
- WebSocket reconnect
- page reload
- browser restart, while the refresh cookie and IndexedDB are still present
- network loss and outbox retry

These events remove local cryptographic state:

- the user revokes this browser under Devices
- login finds the key belongs to another account, or this device was revoked, and replaces it with a new identity

Sign-out keeps the keys so the paired browser can sign in again without a new device row.
