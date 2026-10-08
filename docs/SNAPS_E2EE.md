# Snap encryption

Snaps use the existing `encryptMedia` / `decryptMedia` helpers in `packages/crypto`: AES-256-GCM, a random 32-byte media key, and a 12-byte nonce. The key is not a password, access token, or refresh token.

The unit test `snap sentinel ciphertext does not contain the plaintext marker` seals `QUEPII_SNAP_E2EE_SENTINEL_2026` and checks the ciphertext does not contain that string, that a wrong key throws, and that a flipped byte throws.

A live upload of that marker through the production API was not performed in this change. Object storage was not inspected.
