# Modules 06–10 — Device, Crypto Identity, E2EE Sessions, Connection, Messaging

**Updated:** 2026-10-01  
**Status labels:** see `IMPLEMENTATION_STATUS.md`

## Threat assumptions

- Backend is untrusted for plaintext content.
- Clients own private keys and perform encrypt/decrypt.
- Active couple connection + active device are required for message routing.
- libsignal full Double Ratchet is Gate 1; until then Quepii Session v1 uses published X3DH + symmetric-key ratchet constructions via `@noble/*`.

## Device lifecycle (06)

```text
REGISTER (login/register device) → ACTIVE
ACTIVE → REVOKED (sessions + push revoked)
REVOKED devices cannot refresh or send
```

Schema statuses today: `active | revoked` (suspended/deleted reserved for later migration).

## Cryptographic identity lifecycle (07)

| Key | Purpose | Owner | Generated | Stored | Uploaded? |
|-----|---------|-------|-----------|--------|-----------|
| Identity (Ed25519) | Sign SPK; ECDH via Edwards→Montgomery | Device | Client CSPRNG | IndexedDB / SecureStore | Public only |
| Signed prekey (X25519) | X3DH | Device | Client | Local private; public+sig server | Public+sig |
| One-time prekeys | X3DH | Device | Client | Local private; public server | Public; consumed atomically |
| Session root/chain | Message keys | Device pair | X3DH+HKDF | Client session store | Never |
| Message keys | AES-256-GCM | Device pair | Symmetric ratchet | Ephemeral | Never |

## E2EE session lifecycle (08)

```text
NONE → processPreKeyBundle → ACTIVE (initiator)
NONE → inbound prekey message → ESTABLISHING → ACTIVE (responder)
ACTIVE → REVOKED (device revoke / explicit)
```

Replay: message counters tracked; duplicates rejected. Tamper: AES-GCM auth failure.

## Connection lifecycle (09)

```text
invite (single-use, TTL, hashed) → redeem (TX + FOR UPDATE + unique membership)
connected → disconnect → users.active_connection_id cleared
```

QR payload: `{ v:1, type:"quepii.connection.invite", token }` only.

## Message lifecycle (10)

```text
client encrypt → POST /v1/messages (ciphertext) → store/route → sync → client decrypt
```

Idempotency via `message_id` / `Idempotency-Key`. Authorization: active device + active connection membership.

## Known limitations

- Full Signal DH Double Ratchet / libsignal Gate 1 not complete.
- Web private keys in IndexedDB are not WebAuthn-wrapped yet (OD-003).
- Multi-device historical plaintext access requires explicit future authorization (Module 11+).
- Device `suspended` status not in DB CHECK yet.

## Test coverage

- `packages/crypto` session/identity unit tests
- `apps/api/tests/security/devices-e2ee.test.ts` (revoke, X3DH E2EE, sentinel, invite reuse)
- Existing one-partner concurrency + auth/connection/messages suites
