# Messaging security model

The server routes ciphertext. It does not need plaintext to store, sync, retry, paginate, or emit delivery and read events.

## Boundary

```text
client plaintext → client AEAD → ciphertext → API / websocket / Postgres / Redis / push
```

Push copy is the fixed string "New message" or "Incoming call". Redis push rows store a token fingerprint and that label, not the message.

## What this protocol is

`X3DHSessionProtocol` derives a shared secret from identity, signed prekey, ephemeral, and an optional one-time prekey, then walks two symmetric chains (send and receive) with AES-GCM. Each message key is used once inside the chain. This is not the Signal Double Ratchet. A compromise of the chain key can expose later message keys on that chain. Do not call this full forward secrecy.

## Receipt privacy

`clampReceiptStatus` turns a read ack into delivered when `privacy_settings.read_receipts` is false. The partner is not told the message was read.

## Logging

Message routes log request failures through the shared error helper. They do not log ciphertext or plaintext. Clients must not `console.log` session keys or message text.
