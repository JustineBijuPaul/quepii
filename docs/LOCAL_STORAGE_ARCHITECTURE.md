# Local Storage Architecture

## Classification

| Store | Contents | Sensitivity |
|-------|----------|-------------|
| sessionStorage | access/refresh tokens, lock UX | secret |
| IndexedDB `quepii-crypto-v1` | device private keys | cryptographic |
| IndexedDB `quepii-offline-v1` | encrypted outbox envelopes | encrypted-sensitive |
| SecureStore (mobile) | keys, tokens, PIN hash | cryptographic/secret |

## Offline queue

Compose → encrypt → queue ciphertext → send with idempotency key → remove.

Plaintext message bodies are not persisted in the outbox.
