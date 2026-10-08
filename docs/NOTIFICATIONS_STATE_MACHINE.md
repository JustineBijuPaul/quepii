# Notification states

Queue: Redis list `push:outbox`. A successful provider response is logged as `push_delivery_success`. That means the provider accepted the send, not that the phone displayed it.

Transient failures go to `push:retry` with backoff. Permanent failures and exhausted attempts go to `push:deadletter`. Invalid tokens are revoked in `device_push_tokens`.

`FCM_NOT_CONFIGURED`, `APNS_NOT_CONFIGURED`, and `WEBPUSH_NOT_CONFIGURED` are temporary, so they retry until the attempt cap.
