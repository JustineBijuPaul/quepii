# Messaging performance

No new benchmark was captured in this pass.

What the clients already do:

- Decrypt and network work stay off the send button's first paint: the bubble is inserted after local encrypt, before the flush result.
- Websocket `message.new` waits 400ms and then syncs once, instead of a pull per event with no debounce.
- The web log mounts at most 120 messages. The window is the newest 120, not the oldest 120.
- Outbox flush is single-flight.

Encryption cost is one AES-GCM per message plus the X3DH handshake on the first message to a device. That cost is not removed.
