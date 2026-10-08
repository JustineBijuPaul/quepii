# Messaging test plan

## Automated in this change

- `clampReceiptStatus` read vs disabled
- `applyReceipt` does not regress read (web and mobile helpers)
- Mobile outbox flush returns the sent id
- Existing crypto session tests, including decrypt after the receiver already started an initiator session
- Existing outbox classify / retry tests

## Not run here

- Live sentinel `QUEPII_E2EE_SENTINEL_SECRET_12345` through production Postgres, Redis, and logs
- 100-message offline soak
- Kill-during-ack
- WebSocket authorization with a third user on the live server
- iOS
- Performance traces
- Browser scroll check of the chat log after the order change (needs a logged-in session)

## Manual check after deploy

1. Hard-refresh the website.
2. Install the new APK.
3. Send one message each way.
4. Confirm the sender sees Sent, then Delivered or Read only after the other client has the chat open.
5. Confirm a failed send stays on screen with Try again.
