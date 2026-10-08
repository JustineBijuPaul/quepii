# Messaging implementation report

**Date:** 2026-10-08  
**Status:** PARTIAL. The existing ciphertext pipeline was kept. Delivery ticks, own-message decrypt, and web scroll were corrected. This is not a full WhatsApp-equivalent system and it is not a Signal Double Ratchet.

## Before

- Sync stamped every loaded row, including the sender's own ciphertext, as delivered.
- A flush that sent one outbox item marked every pending bubble sent.
- The phone decrypted its own ciphertext, which fails GCM and can write a bad session.
- Websocket `message.delivered` / `message.read` were published and ignored by both clients.
- Read acks were stored even when the user had receipts disabled, and the API reported `updated: true` when no delivery row changed.
- The web window kept the oldest 120 messages and painted newest at the top.

## After

- Own rows sync as `sent`. Inbound rows have no tick until a real receipt event.
- `sent_ids` is the only set of ids a flush may mark sent.
- Mobile skips decrypt when `sender_device_id` is the local device.
- Both clients apply `applyReceipt` on socket receipt events.
- `clampReceiptStatus` plus `rowCount` gate what the partner is told.
- Web chat shows the newest 120 messages, oldest at the top, and stays put while reading history.

## Platform status

| Surface | Status |
|---|---|
| Web | Image deployed. Logged-in chat showed newest messages at the bottom. A send appeared immediately as “delivery check · Sent”. Three older inbound rows still say they cannot be decrypted. |
| Android | Code updated. Needs a new APK. Not installed on a device in this pass. |
| iOS | No iOS app. Not verified. |

## E2EE

X3DH plus a symmetric send/recv chain. Double Ratchet remains blocked (`packages/crypto` test "Module 70 Double Ratchet is BLOCKED"). Plaintext is not added to the API body. The sender's local cache is the only copy of their own text.

## Tests run

- Web `sync-state.test.ts`: 3 pass
- Mobile `sync-state.test.ts` + `offline-outbox.test.ts`: 5 pass
- API `receipt-policy.test.ts`: 2 pass
- Crypto suite: 16 pass, including decrypt recovery when the receiver had already started a session

Not run: live sentinel through Postgres/Redis/logs, device kill tests, third-user websocket isolation, iOS, performance.

## Known limitations

- Historical messages whose one-time prekey was already consumed can stay undecryptable.
- Sends made before the local plaintext cache cannot be shown again on the sending device.
- Push providers are still an outbox, not a verified FCM/APNs delivery.
- Process kill before the outbox write can lose that one message.

## Beta

Not ready as a WhatsApp-like product. Usable for a supervised beta only after the web image and APK from this change are installed, and only with the cryptographic limit stated above.
