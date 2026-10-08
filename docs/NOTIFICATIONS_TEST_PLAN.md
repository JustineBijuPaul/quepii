# Test plan

Unit tests cover:

- generic body vs the sentinel string
- `web_push` and Expo token routing
- unsafe outbox detection for `QUEPII_NOTIFICATION_E2EE_SENTINEL_2026`

Not run: a real FCM, APNs, Expo, or Web Push send; a locked phone; iOS; two browsers; device revoke against a live token.
