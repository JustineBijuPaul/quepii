# Messaging E2EE implementation

## Implementation

- Identity, signed prekey, one-time prekeys: `packages/crypto`
- Session: `packages/crypto/src/sessions/x3dh.ts`
- Web session bytes: IndexedDB via `apps/web/src/lib/session-store.ts`
- Android session bytes: SecureStore via `apps/mobile/src/lib/session-store.ts`
- Private identity material: web IndexedDB keystore, Android SecureStore. Not uploaded.

## Encrypt before send

`sendEncryptedPayload` calls `protocol.encrypt` and only then `enqueueEncrypted`. The outbox record has `ciphertext` and `protocol_header`. The POST body is that record.

## Decrypt

The recipient opens with the sender device id. If authentication fails on a prekey header, the protocol rebuilds the responder session once and retries. The one-time prekey private key is consumed only after GCM succeeds.

Own ciphertext is not passed to `decrypt`. Doing so stores a useless session under the local device id.

## Not implemented

- Signal Double Ratchet (DH ratchet per message)
- Android Keystore wrapping of the SecureStore key
- iOS Keychain / Secure Enclave build
- A new automated sentinel that inserts `QUEPII_E2EE_SENTINEL_SECRET_12345` through a live browser in this change. Existing API security tests already reject plaintext sentinels in the push outbox. This pass did not re-run that suite against production.
