# Messaging architecture

Authoritative path, 2026-10-08. Do not add a second queue or a plaintext server path.

## Contracts

Shared across web and Android (the only shipping clients):

- `message_id` is the client UUID and the server primary key.
- `idempotency_key` repeats that same id.
- Envelope: `ciphertext`, `protocol_header`, `protocol_version` (1).
- Delivery states the UI may show: sending, queued, retrying, failed, sent, delivered, read.
- Websocket types: `message.new`, `message.delivered`, `message.read`. Payloads are ids and conversation id.

## Who is authoritative

| Concern | Authority |
|---|---|
| Ciphertext creation | Sending client |
| Message row and ordering time | API `server_received_at` |
| Duplicate submit | `message_idempotency` |
| Live hint | Websocket, then sync |
| Recovery after a lost socket | `GET /v1/conversations/:id/messages` latest page |
| Delivered / read | Recipient device ack, stored in `message_delivery` |
| Plaintext | Recipient client, plus the sender's local cache |

If the socket and REST both surface the same id, `upsertByMessageId` keeps one row.

## Ordering

Clients decrypt a page from oldest `created_at` to newest, then render newest at the bottom (web) or with an inverted list (Android). Arrival time is not the order key.
