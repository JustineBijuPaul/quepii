# Multi-device

Each active device with a push token can be queued, except a device that already has an authenticated WebSocket. That device updates the open chat instead of getting a second OS notice.

Other devices for the same user are still eligible. A revoked device is excluded by `devices.status` and `revoked_at` on the token.
