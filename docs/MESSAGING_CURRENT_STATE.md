# Messaging — current state

Audited 2026-10-08 against the code in this repository. This is the map that later messaging changes must follow. There is one outbox per client, one X3DH session protocol, and one ciphertext message row on the server.

## Flow

```text
Compose (web chat page / mobile chat screen)
  ↓ plaintext stays in memory and a device-local cache
Encrypt (X3DHSessionProtocol.encrypt — client only)
  ↓ ciphertext + protocol header
Outbox (web IndexedDB quepii-offline-v2 / mobile SecureStore quepii.outbox.v1)
  ↓ POST /v1/messages  (idempotency key = message id)
API sendEncryptedMessage
  ↓ ciphertext bytes in Postgres messages
WebSocket message.new to the recipient device only
  ↓ GET sync if the socket event has no body
Recipient decrypt (oldest ciphertext first)
  ↓ plaintext on that device
Ack POST /v1/messages/:id/ack  (delivered or read, no body)
  ↓ message.delivered / message.read to the partner user
Sender UI tick
```

## Step status

| Step | Status | Source of truth | Failure | Security boundary |
|---|---|---|---|---|
| Compose | Implemented web + Android UI | React state | Composer keeps the typed draft until send starts | Plaintext in memory |
| Optimistic row | Implemented | Local message id before the server replies | Row stays on encrypt or send failure | Plaintext local only |
| Encrypt | Implemented, X3DH + symmetric chain | `packages/crypto/src/sessions/x3dh.ts` | Send stays visible and can retry after a session exists | Private keys never uploaded |
| Session store | Implemented | Web IndexedDB, mobile SecureStore | Restart keeps the session record | Not Android Keystore / Secure Enclave wrapped |
| Outbox | Implemented both clients | Same id across retries | Auth pauses; 8 attempts then FAILED; Try again | Ciphertext only |
| API persist | Implemented | `messages` + `message_idempotency` | Duplicate key returns the original id | No plaintext column |
| Realtime | Implemented | Authenticated `/v1/ws`, device publish | Reconnect pulls the latest page | Event carries ids, not bodies, on `message.new` |
| Sync | Implemented | Newest page, older cursor | Oldest-first decrypt so the chain is not skipped | Device-scoped SQL |
| Decrypt | Implemented with one recovery attempt when a local initiator session does not match a prekey message | Session per remote device | UI: unable to decrypt / local copy unavailable | GCM auth failure drops plaintext |
| Receipts | Implemented | `message_delivery` row updated, then websocket | No tick unless `rowCount > 0` | No message text |
| Push | Partial | Redis `push:outbox` title/body is "New message" | No FCM/APNs delivery proof in production | No plaintext |
| iOS | Not a separate app | Android Expo project only | — | — |
| Double Ratchet | Not implemented | Symmetric send/recv chains only | Must not be described as full forward secrecy | — |

## Platform differences

- Web plaintext cache is IndexedDB `quepii-plaintext-v1`. Mobile cache is `quepii-plaintext.json` in the app documents directory. The server never sees either.
- Web message ids use `crypto.randomUUID`. Mobile uses an RFC UUID helper because Hermes may lack `randomUUID`.
- Web list is a scrollable log, newest at the bottom. Mobile uses an inverted list.
- A phone install only picks up client changes after a new APK is published.

## Known limits (do not paper over)

- Both clients calling `processPreKeyBundle` before either has received creates two different initiator secrets. Decrypt retries once as the responder. Messages whose one-time prekey was already deleted cannot be recovered.
- The sender cannot open their own ciphertext. History depends on the local plaintext cache. Sends from before that cache have no text.
- One session record per remote device. A second device needs its own session.
- Media bytes are encrypted before upload. The envelope still goes through the same outbox.
- iOS is not verified. There is no separate iOS binary in this repo.
