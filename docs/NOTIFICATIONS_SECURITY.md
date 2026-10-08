# Notification security

Tokens stay in Postgres. Redis stores a token fingerprint, not the token.

`sanitizePushBody` allows only: New message, New voice message, New snap, Incoming call, New activity. Any other body, including `QUEPII_NOTIFICATION_E2EE_SENTINEL_2026`, becomes “New activity”.

The worker also dead-letters payloads that contain that sentinel.

The service worker only opens `/chat`, `/connect`, `/devices`, `/settings`, or `/connect/…`.
