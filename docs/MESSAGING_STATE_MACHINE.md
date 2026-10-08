# Messaging state machine

UI state is derived from the outbox row and from `message_delivery`. It is not set because a request was attempted.

## Outbox

```text
QUEUED → SENDING → SENT (row removed)
SENDING → RETRY_WAIT → SENDING
SENDING → FAILED
FAILED → QUEUED   only through requeueFailed
```

`DELIVERED` and `FAILED` cannot be moved to `QUEUED` by the generic status writer.

## On-screen ticks

```text
sending / queued / retrying → sent     only when that message id is in flush sent_ids
sent → delivered                    only on message.delivered
delivered → read                    only on message.read
```

`mergeDelivery` refuses to move read back to sent or delivered. Sync of the sender's own ciphertext uses `sent`, not `delivered`, so a refresh cannot paint a tick the partner never confirmed.

## Decrypt

```text
inbound + GCM ok        → plaintext, then ack
inbound + GCM fail      → CRYPTO_VERIFICATION_FAILED, row kept
own ciphertext, no cache → LOCAL_COPY_UNAVAILABLE, decrypt is not called
```
