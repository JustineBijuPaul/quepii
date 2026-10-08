# Messaging delivery reliability

## Idempotency

`sendEncryptedMessage` returns the existing `message_id` when `(user_id, idempotency_key)` is already stored. The recipient socket event is skipped on that duplicate. Retries reuse the outbox id.

## Flush

Web and Android flush are single-flight. They run on startup, when the network returns, when the app or tab becomes visible, on websocket open, on a 30s web interval, and right after enqueue. Items go out in `created_at` order.

A flush that sends one id must not mark every other pending bubble as sent. `sent_ids` is the list that the UI is allowed to move to `sent`.

## Reconnect

Socket close schedules a reconnect. On open the client loads the latest message page and flushes the outbox. A message the server already accepted is deduplicated by id.

## What is not proven on a device in this change

Killing the process in the gap between encrypt and the outbox write can drop that one message. After the outbox write, restart keeps the ciphertext. That kill-window was not executed on a phone in this pass.
