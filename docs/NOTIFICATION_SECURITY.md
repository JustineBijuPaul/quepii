# Notification Security

## Principle

Push providers are outside the E2EE trust boundary. Payloads never include message/media/URL plaintext.

## Minimal payload

```json
{
  "type": "NEW_MESSAGE",
  "conversation_id": "<uuid>",
  "message_id": "<uuid>",
  "title": "Quepii",
  "body": "New message"
}
```

`privacy_mode=hidden` omits title/body. `full` still does not include message text.

## Tokens

Bound to authenticated `device_id`. Revoked on logout/device revoke/explicit DELETE. Outbox stores token fingerprint (SHA-256 prefix), not raw token.
