# Module 69 — Cryptographic Session Lifecycle

## Status

| Area | Status |
|------|--------|
| Explicit session states | **IMPLEMENTED** |
| Durable persistence (Module 44) | **IMPLEMENTED** (SecureStore / IndexedDB) |
| Per-session locking | **IMPLEMENTED** |
| Revocation | **IMPLEMENTED** |
| Rotation policies | **PARTIAL** (signed/OTPK via existing device APIs; session rekey = re-establish) |
| Safety number / verification UI | **PARTIAL** (crypto verification package exists; UX varies) |

## Key inventory (source of truth)

| Key Material | Owner | Storage | Purpose | Lifetime |
|--------------|-------|---------|---------|----------|
| Identity private key | Client | SecureStore / IndexedDB | Identity | Long-lived |
| Identity public key | Client + server metadata | DB `devices` | Identity | Long-lived |
| Signed prekey | Client | Secure storage + public upload | Session establish | Rotating |
| One-time prekeys | Client | Secure storage + public upload | Handshake | Consumable |
| Session / ratchet state | Client | Durable encrypted/local store | Messaging | Continuous |
| Root/chain/message keys | Client only | Inside session record | AEAD | Rotating |

Backend never receives plaintext message content or private keys.

## State machine

`NO_SESSION` → `INITIALIZING` / `PREKEY_FETCH` → `HANDSHAKE` / `ESTABLISHING` → `ACTIVE` / `ESTABLISHED` → (`ROTATING` | `RESTORING` | `MIGRATION_REQUIRED` | `RECOVERY_REQUIRED` | `REVOKED` | `FAILED`)

Legacy labels (`NONE`, `INITIATING`, `REKEYING`) remain accepted.

## Atomicity & concurrency

`X3DHSessionProtocol` serializes encrypt/decrypt/process/revoke per remote device id:

```text
Load → Validate → Encrypt/Decrypt → Advance → Persist → Return
```

## Evidence

- `packages/crypto/src/sessions/x3dh.ts`
- `apps/mobile/src/lib/session-store.ts`
- `apps/web/src/lib/session-store.ts`
- `packages/crypto/src/sessions/sessions.test.ts` (concurrent encrypt)
