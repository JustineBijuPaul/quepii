# Voice notes E2EE

Encryption is `encryptMedia` in `packages/crypto/src/media/index.ts`: AES-256-GCM, random 32-byte media key, 12-byte nonce, SHA-256 of the ciphertext. The media key and nonce travel only inside the existing session envelope. The object store receives ciphertext.

No separate voice cipher was added. No server-side transcription exists.

A unit test encrypts `QUEPII_VOICE_E2EE_SENTINEL_2026` and asserts the ciphertext does not contain that string, a wrong key throws, and tampered bytes throw. A live upload of that marker into object storage, Postgres, Redis, and logs was not run in this session.
