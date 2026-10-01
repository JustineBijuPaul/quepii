# CRYPTOGRAPHY_SPEC.md

# Quepii Cryptography Specification

**Document Version:** 1.0
**Status:** Normative
**Product:** Quepii
**Platforms:** Android, iOS, Web
**Primary Security Goal:** End-to-end confidentiality, integrity, authenticity, forward secrecy, and controlled key lifecycle for private 1-to-1 communication.

---

# 1. Purpose

This document defines the cryptographic architecture and mandatory security requirements for Quepii.

Quepii is a private two-person communication platform. The server is treated as an untrusted transport and storage service for message content.

The cryptographic architecture MUST therefore be designed so that:

1. Plaintext messages are encrypted before leaving the sender's trusted endpoint.
2. Ciphertext remains encrypted while stored on backend infrastructure.
3. The backend cannot decrypt message content.
4. The backend cannot decrypt encrypted media.
5. Message integrity is cryptographically verified.
6. Message authenticity is cryptographically verified.
7. Compromising the backend database does not reveal historical plaintext.
8. Compromising the network does not reveal plaintext.
9. Session keys are rotated.
10. Previous session keys cannot be reconstructed from future session keys under the selected protocol's security assumptions.
11. Device keys are independently managed.
12. Device addition and removal are authenticated.
13. Cryptographic identity changes are detectable.
14. Replay attacks are rejected.
15. Malformed cryptographic inputs fail closed.
16. Application code never implements custom cryptographic primitives.
17. All cryptographic operations use reviewed, maintained libraries.

---

# 2. Security Model

Quepii uses an endpoint-encryption model.

```text
                 UNTRUSTED INFRASTRUCTURE

 ┌──────────┐       ciphertext        ┌──────────────┐
 │ Device A │ ───────────────────────>│              │
 │          │                          │ Quepii       │
 │ Encrypt  │                          │ Backend      │
 └──────────┘                          │              │
                                       │ Store/route  │
 ┌──────────┐       ciphertext        │ only         │
 │ Device B │ <───────────────────────│              │
 │          │                          └──────────────┘
 │ Decrypt  │
 └──────────┘
```

The backend MAY:

* authenticate accounts
* authenticate devices
* route encrypted messages
* store ciphertext
* store encrypted media
* provide synchronization
* provide delivery receipts
* provide push notifications
* coordinate calls
* provide public key bundles
* maintain connection state

The backend MUST NOT possess the private keys necessary to decrypt user content.

---

# 3. Cryptographic Design Principles

## 3.1 No Custom Cryptography

Quepii MUST NOT invent:

* custom encryption algorithms
* custom key exchange algorithms
* custom MAC constructions
* custom signature schemes
* custom ratchets
* custom password hashing
* custom random-number generation
* custom cryptographic protocol negotiation

Quepii SHOULD use mature, reviewed cryptographic protocols and implementations.

The preferred architecture is based on the **Signal Protocol family / libsignal-compatible architecture**, subject to platform/library licensing, maintenance, and security review.

---

# 4. Cryptographic Primitive Policy

The implementation SHOULD use the following classes of primitives.

| Purpose              | Preferred primitive                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------ |
| Identity signatures  | Ed25519 or protocol-native equivalent                                                      |
| Key agreement        | X25519 or protocol-native equivalent                                                       |
| Symmetric encryption | AES-256-GCM or ChaCha20-Poly1305/XChaCha20-Poly1305 where supported                        |
| Hashing              | SHA-256 / SHA-512 or protocol-native hash                                                  |
| KDF                  | HKDF-SHA-256 or protocol-native KDF                                                        |
| Password hashing     | Argon2id                                                                                   |
| Randomness           | OS CSPRNG                                                                                  |
| Transport            | TLS 1.3                                                                                    |
| Calls                | WebRTC DTLS-SRTP                                                                           |
| Secure key storage   | Android Keystore / iOS Keychain/Secure Enclave where applicable / WebCrypto-backed storage |
| Web authentication   | WebAuthn where applicable                                                                  |

The exact primitive selection MUST follow the chosen audited protocol/library implementation rather than mixing primitives arbitrarily.

---

# 5. Cryptographic Randomness

All cryptographically sensitive random values MUST be generated using the operating system's cryptographically secure random number generator.

Examples:

* session keys
* message keys
* media encryption keys
* nonces
* salts
* challenge values
* device identifiers where random generation is appropriate
* recovery material

The following MUST NOT be used for cryptographic randomness:

```text
Math.random()
Date.now()
timestamps
incrementing counters as keys
UUIDs as encryption keys
user IDs
database IDs
device names
email addresses
```

Platform sources:

### Android

Use Android's secure cryptographic APIs / `SecureRandom`.

### iOS

Use system cryptographic randomness through Apple's security frameworks.

### Web

Use:

```javascript
crypto.getRandomValues()
```

and protocol/library-provided cryptographic APIs.

---

# 6. Key Hierarchy

Quepii MUST maintain separation between different cryptographic purposes.

A conceptual hierarchy is:

```text
Account
   │
   ├── Device A
   │     ├── Identity Key Pair
   │     ├── Signed Pre-Key
   │     ├── One-Time Pre-Key(s)
   │     ├── Session State
   │     └── Local Storage Encryption Keys
   │
   └── Device B
         ├── Identity Key Pair
         ├── Signed Pre-Key
         ├── One-Time Pre-Key(s)
         ├── Session State
         └── Local Storage Encryption Keys
```

Application content keys are derived or generated independently.

Keys MUST NOT be reused across unrelated cryptographic purposes.

---

# 7. Device Identity

Every Quepii installation MUST have a cryptographic device identity.

A device identity consists conceptually of:

```text
Device Identity:
    device_id
    identity_public_key
    identity_private_key
    signed_pre_key
    signed_pre_key_signature
    one_time_pre_keys
```

The backend MAY store:

```text
device_id
identity_public_key
signed_pre_key
signed_pre_key_signature
one_time_pre_key_public_keys
key metadata
```

The backend MUST NOT receive:

```text
identity_private_key
signed_pre_key_private_key
one_time_pre_key_private_keys
session keys
message keys
media encryption keys
```

---

# 8. Identity Key Pair

Each device MUST generate an identity key pair during secure registration.

Conceptually:

```text
IdentityPrivateKey
        │
        └──── derives/signs ────> IdentityPublicKey
```

The private identity key:

* MUST be generated locally.
* MUST never be transmitted to the backend.
* MUST never appear in logs.
* MUST never be included in analytics.
* MUST be protected by platform secure storage where possible.

---

# 9. Identity Key Storage

## Android

Sensitive long-term keys SHOULD be protected using Android Keystore-backed mechanisms.

Where possible:

```text
App
 ↓
Android Keystore
 ↓
Hardware-backed security
```

The exact hardware-backed guarantees vary by device.

Quepii MUST NOT assume every Android device provides identical hardware security.

---

## iOS

Use:

* Keychain
* Secure Enclave where supported and appropriate

The application MUST NOT assume that every cryptographic operation can or should occur directly inside Secure Enclave.

Secure Enclave is a protected hardware facility, not a general-purpose encrypted database.

---

## Web

Web key storage requires special care.

Potential mechanisms include:

* WebCrypto
* IndexedDB
* non-exportable `CryptoKey` objects where supported
* WebAuthn for authentication

The web application MUST assume that:

```text
Browser extensions
malicious scripts
XSS
compromised browser
malicious local software
```

can defeat endpoint security.

Web E2EE therefore depends heavily on application integrity.

---

# 10. Key Backup Policy

Quepii MUST NOT automatically upload private identity keys to the backend in plaintext.

If encrypted backup is implemented:

```text
User secret
      │
      ▼
KDF
      │
      ▼
Backup Encryption Key
      │
      ▼
Encrypted Key Backup
      │
      ▼
Backend
```

The backend stores only encrypted backup material.

The server MUST NOT have the secret necessary to decrypt the backup.

---

# 11. Passwords

If Quepii supports passwords, passwords MUST NOT be used directly as encryption keys.

Use a password hashing function such as:

```text
Argon2id
```

for authentication credential storage.

Example conceptual process:

```text
password
   │
   ▼
Argon2id
   │
   ▼
password verifier
```

Passwords MUST NOT be:

* logged
* stored plaintext
* encrypted reversibly
* included in analytics
* included in crash reports

---

# 12. Authentication vs Encryption

Authentication and E2EE MUST remain conceptually separate.

A valid authenticated account does not automatically prove cryptographic identity.

Example:

```text
Account Authentication
        │
        ▼
"Who owns this account?"

Cryptographic Identity
        │
        ▼
"Which device/key is communicating?"
```

Quepii MUST authenticate both layers appropriately.

---

# 13. Connection / Couple Establishment

Quepii allows exactly two connected users.

The connection process MUST NOT simply establish:

```text
user_id_A ↔ user_id_B
```

It MUST also establish cryptographic identities.

Conceptual flow:

```text
User A
  │
  │ create connection invitation
  ▼
One-Time Token / QR
  │
  ▼
User B
  │
  │ accepts
  ▼
Backend validates connection
  │
  ▼
Device identity exchange
  │
  ▼
Session establishment
  │
  ▼
Cryptographically authenticated channel
```

---

# 14. QR / Link Security

Connection links and QR codes MUST contain short-lived, high-entropy, single-use secrets.

They MUST NOT contain long-lived private keys.

Example conceptual payload:

```text
https://quepii.app/connect/<random-secret>
```

The random secret MUST:

* have sufficient entropy
* expire
* be single-use
* become invalid after successful connection
* be invalidated after cancellation
* be rate limited

QR/link tokens MUST NOT be reused as permanent authentication credentials.

---

# 15. Session Establishment

Quepii SHOULD use an established asynchronous secure messaging protocol such as the Signal Protocol architecture.

A conceptual session establishment uses:

```text
Initiator Identity Key
        +
Recipient Identity Key
        +
Signed Pre-Key
        +
Optional One-Time Pre-Key
        │
        ▼
Authenticated Key Agreement
        │
        ▼
Initial Shared Secret
        │
        ▼
Root Key
        │
        ▼
Sending / Receiving Chains
```

The exact handshake MUST be implemented through the selected audited protocol library.

---

# 16. Pre-Key Architecture

Each device SHOULD maintain:

### Identity Key

Long-term identity.

### Signed Pre-Key

Medium-term public key signed by the identity key.

### One-Time Pre-Keys

Short-lived public keys consumed during session establishment.

Conceptually:

```text
Identity Key
     │
     └── signs
          │
          ▼
    Signed Pre-Key

One-Time Pre-Key 1
One-Time Pre-Key 2
One-Time Pre-Key 3
...
```

The backend stores public components only.

---

# 17. Signed Pre-Key Rotation

Signed pre-keys MUST be periodically rotated.

Rotation policy SHOULD be based on:

* time
* device lifecycle
* security events
* explicit device reset
* library protocol requirements

Old signed pre-keys MUST remain available for an appropriate overlap period required by the protocol.

---

# 18. One-Time Pre-Key Consumption

One-time pre-keys MUST be single-use.

After successful consumption:

```text
unused → reserved → consumed
```

A consumed one-time pre-key MUST NOT be reused.

The backend MUST atomically mark one-time pre-keys as consumed.

---

# 19. Session Keys

The session MUST NOT use one static symmetric key for all messages.

Quepii SHOULD use a ratcheting architecture.

Conceptually:

```text
Root Key
   │
   ├── Sending Chain
   │       ├── Message Key 1
   │       ├── Message Key 2
   │       ├── Message Key 3
   │       └── ...
   │
   └── Receiving Chain
           ├── Message Key 1
           ├── Message Key 2
           ├── Message Key 3
           └── ...
```

---

# 20. Message Encryption

Every encrypted message MUST use a unique message encryption key.

Conceptually:

```text
Message
   │
   ▼
Message Key
   │
   ▼
AEAD Encryption
   │
   ├── Ciphertext
   ├── Nonce
   └── Authentication Tag
```

The exact construction is protocol-defined.

The plaintext MUST never be sent to the backend.

---

# 21. Message Encryption Properties

Message encryption MUST provide:

* confidentiality
* integrity
* authenticity
* replay resistance
* key separation
* forward secrecy through the ratchet
* recovery from temporary message loss where supported by the protocol

---

# 22. Associated Authenticated Data

Authenticated metadata MAY be included as AEAD associated data.

Potential fields:

```text
protocol_version
conversation_id
sender_device_id
recipient_device_id
message_type
message_sequence
protocol_version
```

Sensitive plaintext SHOULD NOT be unnecessarily placed into associated data because associated data is not encrypted.

Example:

```text
AAD = {
    protocol_version,
    conversation_id,
    sender_device_id,
    recipient_device_id,
    message_type
}
```

The exact AAD structure MUST be versioned.

---

# 23. Nonce Requirements

AEAD nonce/IV requirements MUST follow the selected cryptographic library.

The implementation MUST NOT accidentally reuse a nonce with the same encryption key.

Nonce generation MUST be deterministic only where the protocol explicitly defines it safely.

The application MUST NOT manually improvise nonce management.

---

# 24. Message Envelope

A conceptual encrypted message envelope:

```json
{
  "version": 1,
  "conversation_id": "...",
  "sender_device_id": "...",
  "recipient_device_id": "...",
  "message_id": "...",
  "ciphertext": "...",
  "protocol_header": "...",
  "created_at": "...",
  "delivery_metadata": "..."
}
```

The exact schema belongs in `API_SPEC.md`.

Sensitive plaintext MUST NOT appear in the envelope.

---

# 25. Message IDs

Message IDs MUST NOT be encryption keys.

They SHOULD be generated using cryptographically secure randomness or protocol-safe identifiers.

Example:

```text
message_id = random 128-bit or stronger identifier
```

The same message ID MAY be used for idempotency and delivery tracking, but MUST NOT replace cryptographic replay protection.

---

# 26. Replay Protection

Quepii MUST reject replayed cryptographic messages.

Replay detection SHOULD rely on the selected messaging protocol's:

* message counters
* ratchet state
* skipped-message-key handling
* session state

The backend MAY additionally maintain idempotency records.

However:

```text
database uniqueness ≠ cryptographic replay protection
```

Both layers are required.

---

# 27. Out-of-Order Messages

Mobile networks frequently deliver messages out of order.

The cryptographic implementation SHOULD support skipped message keys according to the selected protocol.

Example:

```text
Message 1
Message 2
Message 4
Message 3
```

Receiving Message 4 MUST NOT permanently destroy the ability to decrypt Message 3 when protocol rules permit delayed delivery.

Skipped message keys MUST have bounded storage.

---

# 28. Skipped Message-Key Limits

To prevent memory exhaustion:

```text
MAX_SKIPPED_MESSAGE_KEYS
```

MUST be enforced.

Excessive message gaps MUST cause the session to enter a safe recovery state rather than allocating unbounded memory.

---

# 29. Ratchet State Persistence

Session state MUST be stored securely and atomically.

A crash during ratchet-state update MUST NOT corrupt the session irrecoverably if the protocol/library supports transactional state handling.

Implementations SHOULD use:

```text
write new state
verify persistence
atomically commit
```

rather than mutating sensitive state in-place without recovery.

---

# 30. Forward Secrecy

Quepii MUST provide forward secrecy through the selected ratcheting protocol.

The intended property is:

> Compromise of current session material should not automatically reveal previously protected messages.

This depends on correct ratchet-state deletion and protocol implementation.

---

# 31. Post-Compromise Security

Where supported by the selected protocol, Quepii SHOULD provide post-compromise recovery.

After a device temporarily becomes compromised and later regains a secure state, subsequent ratchet activity should allow the session to establish fresh secrets.

This property depends on:

* continued ratchet progression
* fresh DH material
* correct key deletion
* secure endpoint recovery

---

# 32. Key Deletion

Sensitive ephemeral keys SHOULD be deleted as soon as they are no longer required.

Examples:

* consumed message keys
* expired media keys
* old ephemeral session material
* obsolete one-time pre-key private material

However, secure deletion from general-purpose storage cannot always be guaranteed.

The specification MUST NOT claim guaranteed forensic erasure from:

* SSDs
* flash storage
* OS snapshots
* backups
* swap
* memory dumps
* compromised devices

---

# 33. Device Verification

Users MUST be able to verify the cryptographic identity of the other device.

Possible mechanisms:

### Safety Number

Display a human-verifiable cryptographic fingerprint.

Example:

```text
XXX XXX XXX
XXX XXX XXX
XXX XXX XXX
```

or QR-based verification.

---

# 34. Safety Number Calculation

The verification fingerprint SHOULD be derived from the long-term cryptographic identities.

Conceptually:

```text
Identity_A_Public_Key
        +
Identity_B_Public_Key
        │
        ▼
Canonical Serialization
        │
        ▼
Hash / Fingerprint
        │
        ▼
Human / QR Verification
```

The implementation MUST use a canonical serialization.

Different platforms MUST calculate the same fingerprint for the same identities.

---

# 35. Identity Change

If a contact's cryptographic identity changes unexpectedly:

```text
OLD IDENTITY
     ↓
CHANGE DETECTED
     ↓
SECURITY EVENT
     ↓
USER NOTIFICATION
```

Quepii MUST NOT silently replace a verified identity.

The user MUST be informed that:

> The security identity of this device has changed.

The application SHOULD require explicit user acknowledgement before continuing sensitive communication when appropriate.

---

# 36. Device Addition

Adding a new device MUST be an authenticated operation.

Example:

```text
Existing Device
      │
      │ authenticate
      ▼
New Device
      │
      ▼
Device Verification
      │
      ▼
New Identity Registered
```

The backend MUST NOT allow arbitrary authenticated sessions to attach new devices without authorization.

---

# 37. Device Revocation

Users MUST be able to revoke devices.

After revocation:

```text
Device
   ↓
Revoked
   ↓
No new sessions
No message decryption
No key retrieval
No push delivery
```

Existing sessions involving the revoked device SHOULD be invalidated or rotated according to protocol rules.

---

# 38. Multi-Device Messaging

If multiple devices are supported, each device MUST have its own cryptographic identity.

Do NOT use:

```text
Account
   ↓
One private key shared across devices
```

Instead:

```text
Account
 ├── Device A Identity
 ├── Device B Identity
 └── Device C Identity
```

Each device receives encrypted message material appropriate for that device.

---

# 39. Media Encryption

Media MUST NOT be uploaded to object storage as plaintext.

Examples:

* images
* videos
* GIFs
* documents
* voice notes
* audio recordings
* attachments

Encryption flow:

```text
Original Media
      │
      ▼
Generate Random Media Key
      │
      ▼
AEAD Encrypt Media
      │
      ├── Ciphertext
      ├── Nonce
      └── Authentication Tag
      │
      ▼
Object Storage
```

---

# 40. Per-Object Media Keys

Every media object SHOULD have an independent random encryption key.

Example:

```text
Image A → Key A
Image B → Key B
Video A → Key C
Voice Note A → Key D
```

Do NOT use one permanent conversation key to encrypt all media.

---

# 41. Media Key Distribution

The media encryption key MUST itself be protected through the E2EE channel.

Conceptually:

```text
Media
 │
 ├── encrypted using MediaKey
 │
 ▼
Encrypted Object Storage

MediaKey
 │
 ▼
Encrypted inside E2EE Message
 │
 ▼
Recipient
```

The server sees:

```text
Encrypted media
+
Encrypted media key
```

but cannot recover the plaintext media.

---

# 42. Media Encryption Metadata

Encrypted media metadata MAY include:

```text
algorithm
version
nonce
ciphertext length
content identifier
chunk information
```

Sensitive information SHOULD remain encrypted where practical.

---

# 43. Large Media / Chunk Encryption

Large files SHOULD support chunked encryption.

Conceptual architecture:

```text
File
 │
 ├── Chunk 0 → encrypted
 ├── Chunk 1 → encrypted
 ├── Chunk 2 → encrypted
 └── Chunk N → encrypted
```

The chunking construction MUST avoid nonce reuse.

The implementation MUST define:

```text
file_id
chunk_index
nonce derivation
authentication
finalization
```

as part of a versioned format.

---

# 44. Streaming Media

Streaming SHOULD NOT require decrypting the complete file into plaintext storage.

Where practical:

```text
Encrypted Chunk
       ↓
Authenticated Decryption
       ↓
Playback Buffer
       ↓
Memory / secure temporary handling
```

Temporary plaintext files SHOULD be avoided.

---

# 45. Voice Notes

Voice notes MUST follow the same media encryption model.

Pipeline:

```text
Microphone
   ↓
Audio encoding
   ↓
Encryption
   ↓
Upload ciphertext
```

The backend MUST never receive the plaintext audio stream as part of ordinary message storage.

---

# 46. Snap Encryption

Snaps MUST be encrypted using independent object keys.

Example:

```text
Snap
 ↓
Random Snap Key
 ↓
AEAD
 ↓
Encrypted Blob
```

The snap's key MUST be delivered through the E2EE channel.

---

# 47. Snap Expiration

Expiration is primarily an application/storage control, not a cryptographic guarantee.

After expiration:

```text
Server copy → deleted
Client copy → deleted where possible
Key material → discarded where possible
```

However, Quepii MUST NOT claim that expiration guarantees destruction of every possible copy.

A recipient may:

* photograph the screen
* record the screen
* copy decrypted data
* use a compromised device

---

# 48. Social Media Links

Shared links SHOULD normally be treated as message content and therefore encrypted inside the E2EE message.

Example:

```text
Instagram URL
     ↓
Message plaintext
     ↓
E2EE
     ↓
Ciphertext
```

The server SHOULD NOT need to know the URL.

---

# 49. Link Preview Security

Automatic link previews create a significant privacy risk.

If the backend fetches arbitrary URLs to generate previews:

```text
User → Quepii Server → Third-party URL
```

the third-party server may learn that the URL was requested by Quepii infrastructure.

For strict privacy:

* previews SHOULD be generated client-side where practical
* external requests SHOULD be controlled
* SSRF protections MUST exist if backend fetching is supported
* preview fetching MUST NOT expose plaintext message contents unnecessarily

---

# 50. Sticker Encryption

Stickers transmitted as private conversation content MUST be handled according to the message/media classification.

Static public sticker packs MAY be fetched without E2EE.

Private/custom stickers MUST be encrypted if they contain user-generated private content.

---

# 51. Call Security

Quepii calls use WebRTC.

WebRTC provides:

```text
DTLS
+
SRTP
```

for encrypted media transport.

Conceptually:

```text
Caller
   │
   │ encrypted WebRTC media
   ▼
Recipient
```

or:

```text
Caller
   │
   ▼
TURN Relay
   │
   ▼
Recipient
```

TURN MUST NOT decrypt the media.

---

# 52. Call Signaling

WebRTC signaling data MUST itself be protected.

Signaling messages may include:

* SDP
* ICE candidates
* call identifiers
* session state
* device information

Signaling MUST use:

```text
HTTPS/TLS
+
authenticated authorization
+
appropriate E2EE protection where sensitive signaling is involved
```

---

# 53. Call Identity Verification

The application SHOULD provide a way to associate a call with the verified device identities of the two participants.

The call MUST NOT be accepted solely because an arbitrary authenticated account requests a call.

---

# 54. WebRTC IP Privacy

Direct peer-to-peer WebRTC can expose network information such as IP addresses.

Quepii SHOULD use TURN where appropriate if minimizing peer IP exposure is a product requirement.

Privacy configuration SHOULD balance:

* latency
* cost
* reliability
* IP privacy

The application MUST NOT claim that WebRTC inherently hides peer IP addresses.

---

# 55. TLS

All network communication MUST use modern TLS.

Minimum:

```text
TLS 1.3
```

TLS 1.2 MAY be supported only where required for compatibility and where securely configured.

Deprecated protocols MUST NOT be enabled unnecessarily.

---

# 56. TLS Does Not Replace E2EE

TLS protects:

```text
Device ↔ Server
```

E2EE protects:

```text
Device A ↔ Device B
```

Therefore:

```text
TLS
+
E2EE
```

are both required.

If the server is compromised, TLS alone does not protect stored message plaintext.

---

# 57. Database Encryption

Database storage SHOULD use infrastructure-level encryption at rest.

However:

```text
Database encryption at rest ≠ E2EE
```

Even if the database is encrypted at the disk/storage layer, the application server could potentially access decrypted application data.

Therefore sensitive user content MUST remain application-level encrypted.

---

# 58. Object Storage

Object storage MUST contain ciphertext for private media.

Recommended conceptual structure:

```text
bucket/
    encrypted/
        conversation/
            object-id
```

Object storage credentials MUST NOT grant arbitrary access to the entire storage system.

Use least-privilege credentials.

---

# 59. Redis

Redis MUST NOT contain:

* plaintext messages
* plaintext media keys
* identity private keys
* session private keys

Redis may contain:

* presence state
* rate-limit counters
* connection state
* temporary delivery state
* ephemeral call coordination state

Sensitive ephemeral cryptographic material SHOULD be avoided.

---

# 60. Push Notifications

Push notification payloads MUST NOT contain plaintext sensitive message content.

Avoid:

```json
{
  "message": "I love you ❤️"
}
```

Prefer:

```json
{
  "type": "new_message",
  "conversation_id": "...",
  "message_id": "..."
}
```

The client then securely retrieves the ciphertext and decrypts locally.

---

# 61. Notification Privacy

Lock-screen notifications SHOULD support privacy-preserving modes.

Example:

```text
Quepii
New message
```

instead of:

```text
John:
"I love you, call me."
```

The user MAY configure notification visibility.

---

# 62. Local Message Storage

Decrypted message content stored locally SHOULD be protected.

Mobile:

```text
Encrypted Database
+
Platform Secure Storage
+
Application Lock
```

Web:

```text
IndexedDB / browser storage
+
WebCrypto
+
WebAuthn where applicable
```

The application MUST minimize plaintext persistence.

---

# 63. Local Database Encryption

If a local database is used:

```text
Database
   ↓
Encrypted at rest
```

The database encryption key MUST NOT simply be hardcoded in the application.

The key SHOULD be protected through platform secure storage.

---

# 64. App Lock

Biometric authentication protects local access to the application.

Examples:

* Android BiometricPrompt
* iOS LocalAuthentication

Biometric authentication SHOULD unlock access to locally stored cryptographic material rather than being treated as a cryptographic identity itself.

---

# 65. Biometrics Are Not Encryption Keys

Fingerprint/Face ID should be understood as:

```text
User presence/authentication
```

not:

```text
AES key
```

Quepii SHOULD use platform authentication APIs to authorize access to secure keys.

---

# 66. Application Background Protection

When the app enters the background:

```text
Sensitive UI
      ↓
Privacy Shield
```

The application SHOULD hide sensitive content from:

* app switcher previews
* screenshots where platform controls permit
* background snapshots

Platform limitations MUST be documented.

---

# 67. Screenshot Protection

Android provides stronger screenshot controls than some other platforms.

Where technically available, Quepii MAY prevent screenshots of sensitive screens.

However, this MUST NOT be treated as absolute protection.

A second camera can still capture the display.

---

# 68. Clipboard Security

Sensitive plaintext SHOULD NOT automatically be copied to the clipboard.

If copy functionality exists:

* warn users where appropriate
* minimize clipboard retention
* avoid copying cryptographic secrets
* avoid copying private keys
* clear application-owned sensitive clipboard values where platform behavior permits

---

# 69. Logging Policy

Plaintext sensitive content MUST NOT appear in:

```text
application logs
server logs
analytics
error messages
crash reports
metrics
traces
debug output
```

Forbidden examples:

```text
console.log(message)
logger.info(messageText)
logger.error(mediaKey)
logger.debug(privateKey)
```

---

# 70. Error Handling

Cryptographic errors MUST fail closed.

Example:

```text
Decryption fails
     ↓
DO NOT display partial plaintext
DO NOT retry indefinitely
DO NOT bypass verification
DO NOT fallback to plaintext
```

Instead:

```text
DecryptError
   ↓
Secure error state
   ↓
Recovery / session repair
```

---

# 71. Algorithm Negotiation

Clients MUST NOT blindly accept arbitrary algorithms advertised by a server.

Supported cryptographic suites MUST be versioned and allowlisted.

Example:

```text
SUPPORTED_PROTOCOL_VERSION = 1
SUPPORTED_CIPHER_SUITE = ...
```

Unknown cryptographic versions SHOULD fail safely.

---

# 72. Cryptographic Versioning

Every cryptographic object format MUST include a version.

Examples:

```text
message_crypto_version
media_crypto_version
key_bundle_version
backup_crypto_version
```

Example:

```json
{
  "crypto_version": 1,
  "ciphertext": "..."
}
```

Cryptographic migrations MUST be planned before deployment.

---

# 73. Key Rotation

Key rotation SHOULD occur for:

* identity lifecycle events
* signed pre-key expiry
* session ratchet progression
* device replacement
* device revocation
* suspected compromise
* protocol upgrades

Rotation MUST NOT silently invalidate messages without a defined recovery process.

---

# 74. Compromise Recovery

If a device is suspected to be compromised:

```text
1. Revoke device
2. Invalidate active sessions
3. Generate new identity/session material
4. Re-establish verified sessions
5. Notify user
6. Audit security events
```

Old private keys MUST NOT be reused if compromise is confirmed.

---

# 75. Server Compromise Scenario

Assume:

```text
Attacker obtains:
- database
- object storage
- Redis
- API credentials
- message ciphertext
```

Expected result:

```text
Message plaintext → unavailable
Media plaintext → unavailable
Private identity keys → unavailable
Session keys → unavailable
```

The attacker MAY still obtain:

* ciphertext
* metadata
* timestamps
* account information
* IP addresses
* traffic patterns
* message sizes
* device metadata

Therefore metadata minimization remains important.

---

# 76. Metadata Protection

E2EE does not automatically hide metadata.

Potential metadata:

```text
sender
recipient
time
message size
frequency
IP address
device information
connection state
push token
```

Quepii SHOULD minimize retained metadata.

Where possible:

* minimize logs
* minimize retention
* avoid plaintext message previews
* avoid unnecessary third-party analytics
* avoid storing unnecessary message relationships
* delete expired temporary data

---

# 77. Traffic Analysis

An observer may infer communication patterns from:

```text
packet timing
packet size
connection frequency
IP addresses
```

Quepii SHOULD document that E2EE does not automatically provide traffic-analysis resistance.

Advanced metadata protection such as padding, batching, or relay architecture MAY be evaluated separately.

---

# 78. Key Transparency

A future security enhancement SHOULD consider key transparency.

Purpose:

```text
Detect malicious server-side key substitution.
```

Conceptually:

```text
Device identity
      ↓
Transparency log
      ↓
Auditable key history
```

This is particularly valuable if the server is malicious rather than merely compromised.

---

# 79. Malicious Server Scenario

The backend MUST be treated as potentially malicious.

A malicious backend could attempt:

* key substitution
* message dropping
* message reordering
* message delay
* ciphertext replacement
* connection manipulation
* metadata collection

Cryptographic identity verification SHOULD make unauthorized key substitution detectable.

---

# 80. Message Tampering

If an attacker modifies ciphertext:

```text
Ciphertext
    ↓
AEAD authentication
    ↓
FAIL
```

The application MUST reject the modified message.

It MUST NOT display partially decrypted content.

---

# 81. Media Tampering

The same principle applies to media.

```text
Encrypted Media
      ↓
Authentication Check
      ↓
PASS → decrypt
FAIL → reject
```

Corrupted or modified media MUST NOT be silently accepted.

---

# 82. Key Separation

Different purposes MUST use separate keys.

Bad:

```text
MasterKey
 ├── messages
 ├── media
 ├── backups
 ├── authentication
 └── database
```

Preferred:

```text
Identity Keys
Session Keys
Message Keys
Media Keys
Backup Keys
Local Storage Keys
```

Key derivation MUST use explicit domain separation.

---

# 83. Domain Separation

If HKDF or another KDF is used, different purposes MUST have different context labels.

Conceptually:

```text
HKDF(
    input_key,
    salt,
    info = "quepii/message/v1"
)
```

versus:

```text
HKDF(
    input_key,
    salt,
    info = "quepii/media/v1"
)
```

This prevents accidental cross-purpose key reuse.

---

# 84. Key Context Binding

Cryptographic operations SHOULD bind keys to their intended context.

Potential context:

```text
protocol version
conversation
device
message type
direction
purpose
```

A media key MUST NOT accidentally become valid as a session key.

---

# 85. Sender / Receiver Direction Separation

Sending and receiving chains MUST remain cryptographically distinct.

Conceptually:

```text
Root
 ├── "send"
 └── "receive"
```

Direction labels MUST be part of protocol derivation where required.

---

# 86. Conversation Binding

Keys SHOULD be associated with a specific conversation/session.

A key derived for:

```text
Conversation A
```

MUST NOT automatically be accepted for:

```text
Conversation B
```

---

# 87. Device Binding

Messages SHOULD be cryptographically bound to the expected device/session where the selected protocol supports it.

This prevents ciphertext from being blindly redirected between device contexts.

---

# 88. Authentication Tags

Authenticated encryption MUST be used for protected content.

Plain encryption such as:

```text
AES-CBC without authentication
```

MUST NOT be introduced for new Quepii cryptographic formats.

Avoid constructions where integrity is handled incorrectly or separately.

---

# 89. Encryption Before Upload

The client MUST encrypt private content before upload.

Correct:

```text
File
 ↓
Encrypt
 ↓
Upload
```

Incorrect:

```text
File
 ↓
Upload
 ↓
Server encrypts
```

The latter is not E2EE.

---

# 90. Download and Decryption

Correct flow:

```text
Encrypted object
       ↓
Download
       ↓
Verify integrity
       ↓
Decrypt locally
       ↓
Display/play
```

The server MUST NOT decrypt the object during download.

---

# 91. Memory Handling

Applications SHOULD minimize plaintext lifetime in memory.

Sensitive buffers SHOULD be:

* short-lived
* scoped
* released promptly
* excluded from logs

Where platform APIs permit secure memory handling, they SHOULD be used.

However, mobile/web applications MUST NOT claim perfect memory erasure.

---

# 92. Crash Reporting

Crash reporting systems MUST be configured to avoid capturing:

* plaintext messages
* private keys
* media keys
* decrypted media
* session state
* authentication secrets

Crash dumps SHOULD be treated as sensitive security artifacts.

---

# 93. Analytics

Product analytics MUST NOT collect plaintext communication data.

Forbidden:

```text
message_content
message_text
media_content
voice_content
private keys
decrypted URLs
```

Allowed analytics SHOULD be minimized and aggregated.

---

# 94. Third-Party SDKs

Third-party SDKs MUST NOT receive cryptographic secrets unless explicitly required and security-reviewed.

Before adding an SDK, evaluate:

```text
Does it access:
- messages?
- clipboard?
- contacts?
- files?
- microphone?
- camera?
- network?
- storage?
```

Unnecessary SDKs SHOULD be avoided.

---

# 95. Supply Chain Security

Cryptographic libraries MUST be pinned to known versions.

Dependency management SHOULD include:

* lockfiles
* dependency scanning
* vulnerability monitoring
* signature/provenance verification where available
* controlled upgrades
* security review for crypto-library upgrades

A compromised dependency can defeat application-level cryptography.

---

# 96. Cryptographic Library Requirements

The selected cryptographic library SHOULD have:

* active maintenance
* public documentation
* security review/audit history where available
* stable versioning
* appropriate platform support
* established usage
* clear security guarantees

The project MUST record the exact library and version used in production.

---

# 97. Protocol Implementation Policy

Application developers MUST NOT directly implement:

```text
X25519
Ed25519
AES-GCM
ChaCha20
HKDF
Signal ratchet
```

unless the implementation is itself a well-established cryptographic library API.

Application code should call the library's safe high-level interfaces.

---

# 98. Cryptographic API Abstraction

The application SHOULD isolate cryptography behind a dedicated interface.

Example:

```text
CryptoService

createIdentity()
createSession()
encryptMessage()
decryptMessage()
encryptMedia()
decryptMedia()
verifyIdentity()
rotateKeys()
revokeDevice()
```

Business logic MUST NOT manipulate raw cryptographic primitives throughout the application.

---

# 99. Suggested Module Structure

```text
crypto/
├── identity/
│   ├── identity-service
│   ├── device-identity
│   └── verification
│
├── sessions/
│   ├── session-manager
│   ├── prekeys
│   └── ratchet-state
│
├── messaging/
│   ├── message-encryption
│   ├── message-decryption
│   └── replay-protection
│
├── media/
│   ├── media-encryption
│   ├── media-key-management
│   └── chunk-encryption
│
├── storage/
│   ├── secure-storage
│   └── encrypted-database
│
└── recovery/
    ├── key-rotation
    └── device-revocation
```

---

# 100. Server Cryptographic Responsibilities

The backend MAY perform:

```text
TLS
authentication token verification
signed request verification
rate limiting
key bundle distribution
device authorization
cryptographic metadata validation
ciphertext routing
ciphertext storage
```

The backend MUST NOT perform:

```text
message decryption
media decryption
voice-note decryption
snap decryption
private-key recovery
session-key recovery
```

---

# 101. Server Public-Key Directory

The backend may maintain a public-key directory.

Example:

```text
Device A
 ├── identity public key
 ├── signed pre-key
 └── one-time pre-keys

Device B
 ├── identity public key
 ├── signed pre-key
 └── one-time pre-keys
```

Public key data MUST be authenticated and versioned.

---

# 102. Public-Key Substitution Protection

Clients MUST validate:

```text
signed pre-key signature
identity relationship
protocol version
device status
```

The client MUST NOT blindly trust arbitrary public keys supplied by the server.

---

# 103. Connection Authorization

The backend MUST enforce the product invariant:

```text
one account
    ↓
maximum one active partner connection
```

Cryptography alone does not enforce this business rule.

The authorization layer MUST enforce it.

---

# 104. Cryptographic Audit Events

Security-sensitive events SHOULD be recorded as minimal audit metadata.

Examples:

```text
identity_created
device_added
device_revoked
identity_changed
session_established
session_reset
key_rotation
verification_changed
```

Audit records MUST NOT contain private keys or plaintext messages.

---

# 105. Security Event Handling

If a critical cryptographic event occurs:

```text
Identity mismatch
        ↓
Security event
        ↓
User notification
        ↓
Optional session suspension
        ↓
Verification/recovery
```

---

# 106. Recovery From Corrupted Session State

If session state becomes unreadable:

```text
Local session corrupted
        ↓
Do NOT fallback to plaintext
        ↓
Do NOT reuse old keys blindly
        ↓
Initiate secure session recovery
```

The recovery procedure MUST be authenticated.

---

# 107. Logout

Logout SHOULD remove access to local session state according to product requirements.

Long-term device identity behavior MUST be explicitly defined.

A simple logout MUST NOT accidentally:

* expose private keys
* upload private keys
* create duplicate identities
* bypass device verification

---

# 108. Account Deletion

Account deletion SHOULD trigger:

```text
device revocation
session invalidation
key retirement
encrypted media deletion
ciphertext deletion
temporary object deletion
push-token invalidation
```

The exact deletion guarantees MUST be documented separately from cryptographic guarantees.

---

# 109. Backup Security

If cloud backup exists:

```text
plaintext keys
    X
```

Instead:

```text
Encrypted Backup
      ↓
Key derived from user-controlled secret
      ↓
Cloud storage
```

The server MUST NOT possess the backup decryption secret.

---

# 110. Recovery Key

If a recovery key is introduced:

* generate it using CSPRNG
* display it only when appropriate
* never log it
* never send it through ordinary chat
* never store it server-side in plaintext
* strongly warn the user about loss

If the user loses all devices and the recovery secret, cryptographic recovery may intentionally be impossible.

That tradeoff MUST be explicit.

---

# 111. No Silent Key Escrow

Quepii MUST NOT silently maintain a server-side copy of user private keys.

Any escrow architecture would fundamentally change the trust model and MUST be explicitly documented and approved as a separate security architecture.

---

# 112. End-to-End Encryption Invariant

The following invariant MUST hold:

```text
Only authorized endpoints can decrypt private conversation content.
```

The backend MUST NOT be an authorized decryption endpoint.

---

# 113. Cryptographic State Machine

A device/session may transition through:

```text
UNINITIALIZED
      ↓
IDENTITY_CREATED
      ↓
PREKEY_REGISTERED
      ↓
SESSION_PENDING
      ↓
SESSION_ESTABLISHED
      ↓
RATCHETING
      ↓
ROTATING
      ↓
REVOKED
```

Invalid state transitions MUST fail closed.

---

# 114. Device State

```text
ACTIVE
SUSPENDED
REVOKED
DELETED
```

Only `ACTIVE` devices may participate in new cryptographic sessions.

---

# 115. Key State

Long-lived keys SHOULD have explicit lifecycle states:

```text
GENERATED
ACTIVE
ROTATING
RETIRED
REVOKED
DESTROYED
```

---

# 116. Cryptographic State Integrity

Session state MUST NOT be editable by ordinary business logic.

Only the cryptographic subsystem SHOULD mutate:

* ratchet state
* message counters
* chain keys
* identity state
* pre-key state

---

# 117. Concurrency

Cryptographic state updates MUST be serialized.

Two simultaneous operations MUST NOT consume the same:

```text
one-time pre-key
message key
ratchet state
```

Use transactional or serialized state management.

---

# 118. Offline Messaging

Quepii MUST support encrypted messages being queued while the recipient is offline.

The backend stores:

```text
ciphertext
delivery metadata
```

The backend does not need:

```text
plaintext
decryption key
```

---

# 119. Offline Device Security

If a device is offline for an extended period:

* session state remains protected
* stale keys are rotated according to protocol
* revoked devices cannot silently regain authorization
* synchronization MUST verify authenticated state

---

# 120. Clock Security

Cryptographic security MUST NOT depend solely on device wall-clock time.

Timestamps may be manipulated by the local user/device.

Use protocol counters and authenticated state for security decisions.

---

# 121. Nonce / Counter Persistence

If counters are used, they MUST survive application restarts in a safe way.

A crash MUST NOT cause unsafe nonce reuse.

---

# 122. Message Ordering

Message ordering SHOULD be represented separately from cryptographic authenticity.

The server may reorder messages.

The client MUST rely on authenticated protocol state to validate message relationships.

---

# 123. Duplicate Delivery

Duplicate ciphertext delivery is expected in distributed systems.

The client MUST safely handle:

```text
same message
received twice
```

without:

* duplicate plaintext display
* double media decryption
* incorrect ratchet advancement

---

# 124. Encryption Failure

If encryption fails:

```text
Do not send plaintext.
Do not partially upload.
Do not retry with weaker encryption.
```

The operation MUST fail.

---

# 125. Decryption Failure

If decryption fails:

```text
Do not display content.
Do not bypass authentication.
Do not ask server for plaintext.
```

Instead:

```text
secure error
+
session recovery if appropriate
```

---

# 126. Algorithm Downgrade Protection

A malicious server MUST NOT be able to force:

```text
strong algorithm
      ↓
weak algorithm
```

without explicit protocol-level authorization.

Unsupported or deprecated cryptographic suites MUST be rejected.

---

# 127. Protocol Downgrade

Cryptographic protocol versions MUST be authenticated or otherwise protected against downgrade attacks according to the selected protocol.

A client MUST NOT silently downgrade to a legacy insecure protocol.

---

# 128. Testing Requirements

The cryptographic implementation MUST have automated tests for:

### Unit Tests

* key generation
* encryption
* decryption
* signature verification
* key rotation
* identity verification
* replay detection
* nonce handling
* invalid ciphertext
* malformed headers

### Integration Tests

* device registration
* session establishment
* message exchange
* offline delivery
* multi-device operation
* device revocation
* identity changes
* media encryption
* call setup

---

# 129. Negative Cryptographic Tests

Test:

```text
modified ciphertext
wrong key
wrong nonce
wrong AAD
wrong device
wrong conversation
expired key
revoked device
replayed message
malformed ciphertext
truncated ciphertext
invalid signature
unknown protocol version
```

Every case MUST fail safely.

---

# 130. Property-Based Testing

Where practical, cryptographic wrappers SHOULD use property-based testing.

Examples:

```text
decrypt(encrypt(M)) == M
```

for supported inputs.

And:

```text
modify(ciphertext) → decryption failure
```

---

# 131. Fuzzing

Fuzz:

* message envelopes
* cryptographic headers
* ciphertext parsers
* media containers
* chunk metadata
* key bundles
* QR/link payloads
* WebSocket messages

The goal is to detect:

* parser vulnerabilities
* memory corruption
* crashes
* unexpected acceptance
* state-machine violations

---

# 132. Interoperability Testing

All supported platforms MUST produce interoperable cryptographic behavior.

Example:

```text
Android → iOS
iOS → Android
Web → Android
Android → Web
iOS → Web
Web → iOS
```

The same protocol version MUST produce compatible results.

---

# 133. Cross-Platform Serialization

Cryptographic structures MUST use canonical serialization.

Do not depend on platform-specific:

```text
JSON property order
integer representation
Unicode normalization
binary encoding
endianness
```

Use a defined binary or canonical serialization format.

---

# 134. Unicode Handling

Messages may contain arbitrary Unicode.

Cryptographic hashing/signing MUST operate over well-defined byte representations.

The implementation MUST define normalization behavior where relevant.

---

# 135. Constant-Time Requirements

Application code MUST avoid implementing secret-dependent branching around low-level cryptographic operations.

Use vetted library implementations for:

* MAC verification
* signature verification
* key comparison
* cryptographic primitives

---

# 136. Timing Attacks

The backend SHOULD avoid leaking sensitive information through:

* authentication timing
* key lookup timing
* device existence checks
* token validation behavior

Responses SHOULD be normalized where practical.

---

# 137. Rate Limiting

Cryptographic endpoints MUST be rate limited.

Examples:

```text
key bundle requests
connection attempts
QR redemption
device registration
verification attempts
recovery attempts
login attempts
```

Rate limits are an availability and abuse control, not a cryptographic primitive.

---

# 138. Brute Force Resistance

Secrets intended to be user-entered MUST have sufficient entropy or be protected with appropriate rate limits and KDFs.

QR/link tokens MUST have sufficient random entropy so that online guessing is infeasible.

---

# 139. Authentication Token Security

Authentication tokens MUST NOT be treated as E2EE keys.

A stolen access token may authorize API operations but MUST NOT automatically provide message decryption capability.

---

# 140. Separation of Authentication and E2EE

Compromise:

```text
API access token
```

SHOULD NOT automatically reveal:

```text
message plaintext
media plaintext
session keys
identity private keys
```

This separation is a core security objective.

---

# 141. Server-Side Search

Traditional server-side plaintext search is incompatible with strict E2EE.

Quepii SHOULD use client-side search over locally decrypted content.

Example:

```text
Encrypted server storage
       ↓
Client download
       ↓
Local decryption
       ↓
Local index/search
```

---

# 142. Server-Side Moderation

The server cannot inspect strict E2EE plaintext without changing the trust model.

Any moderation system MUST be designed around:

* client-side reporting
* user-initiated content reporting
* abuse metadata
* cryptographic evidence mechanisms

without silently weakening E2EE.

---

# 143. Notifications and Background Processing

Background notification handling MUST NOT require sending plaintext message content to push providers.

Preferred:

```text
Push:
"New Quepii message"

Device:
retrieve ciphertext
decrypt locally
display
```

---

# 144. Push Provider Trust

FCM/APNs/Web Push are treated as transport infrastructure.

They MUST NOT receive:

* plaintext message
* media
* private keys
* message keys

---

# 145. External Services

External services MUST be categorized:

```text
Trusted Endpoint
Cryptographic Infrastructure
Transport Infrastructure
Analytics
Observability
Third-Party Content
```

Private plaintext MUST remain within trusted endpoint boundaries.

---

# 146. Security Boundary Diagram

```text
┌────────────────────────────────────────────────────┐
│                 TRUSTED ENDPOINT A                 │
│                                                    │
│ Identity Keys                                      │
│ Session State                                      │
│ Plaintext Messages                                 │
│ Plaintext Media                                    │
└───────────────────┬────────────────────────────────┘
                    │
                    │ E2EE ciphertext
                    ▼
┌────────────────────────────────────────────────────┐
│                 UNTRUSTED SERVER                   │
│                                                    │
│ Authentication                                    │
│ Routing                                           │
│ Ciphertext Storage                                │
│ Public Key Bundles                                │
│ Metadata                                          │
└───────────────────┬────────────────────────────────┘
                    │
                    │ E2EE ciphertext
                    ▼
┌────────────────────────────────────────────────────┐
│                 TRUSTED ENDPOINT B                 │
│                                                    │
│ Identity Keys                                      │
│ Session State                                      │
│ Plaintext Messages                                 │
│ Plaintext Media                                    │
└────────────────────────────────────────────────────┘
```

---

# 147. What E2EE Protects

The architecture is intended to protect against:

* network interception
* database theft of ciphertext
* object-storage theft of ciphertext
* malicious storage administrators
* compromised backend application servers
* unauthorized database readers
* TLS termination visibility into application plaintext
* ciphertext modification

assuming endpoint keys and cryptographic implementations remain secure.

---

# 148. What E2EE Does Not Protect

E2EE does NOT protect against:

* compromised endpoint devices
* malware
* malicious browser extensions
* rooted devices
* jailbroken devices
* malicious operating systems
* physical screen recording
* external cameras
* screenshots where platform controls cannot prevent them
* recipient intentionally sharing content
* compromised third-party SDKs
* malicious user behavior
* traffic analysis
* all metadata leakage

These limitations MUST be reflected in product documentation.

---

# 149. Security Assumptions

The system assumes:

1. Cryptographic libraries are correctly implemented.
2. Supported operating systems provide their documented security guarantees.
3. Randomness sources are secure.
4. Identity keys remain protected.
5. Users verify devices when prompted.
6. The application package has not been maliciously modified.
7. Supply-chain dependencies have not been compromised.
8. Server authorization logic correctly identifies devices.
9. The underlying protocol implementation is secure.

---

# 150. Threat Model Relationship

This specification MUST be read together with:

```text
PRODUCT_SPEC.md
THREAT_MODEL.md
DATABASE_SPEC.md
API_SPEC.md
SECURITY_SPEC.md
```

`THREAT_MODEL.md` identifies threats.

This document defines the cryptographic controls addressing those threats.

---

# 151. Cryptographic Invariants

The following MUST ALWAYS hold.

## INV-CRYPTO-001

Private identity keys never leave the trusted endpoint.

## INV-CRYPTO-002

Plaintext private messages never reach the backend.

## INV-CRYPTO-003

Private media is encrypted before upload.

## INV-CRYPTO-004

Each device has an independently managed cryptographic identity.

## INV-CRYPTO-005

Cryptographic identity changes are detectable.

## INV-CRYPTO-006

Message authentication failures never result in plaintext display.

## INV-CRYPTO-007

Consumed one-time pre-keys cannot be reused.

## INV-CRYPTO-008

Revoked devices cannot establish new sessions.

## INV-CRYPTO-009

Cryptographic keys are never logged.

## INV-CRYPTO-010

Push services never receive plaintext message content.

## INV-CRYPTO-011

The backend cannot decrypt private media.

## INV-CRYPTO-012

Cryptographic failures fail closed.

## INV-CRYPTO-013

No plaintext fallback exists.

## INV-CRYPTO-014

No custom cryptographic protocol is introduced without formal security review.

---

# 152. Security-Critical Code Review

Any modification involving:

```text
identity
session establishment
ratchet state
key derivation
message encryption
message decryption
media encryption
device verification
device revocation
backup encryption
cryptographic serialization
```

MUST require security-focused code review.

---

# 153. Production Security Gates

Before production release:

### Gate 1 — Library Validation

Confirm:

* selected cryptographic libraries
* exact versions
* supported platforms
* licensing
* security advisories
* maintenance status

### Gate 2 — Protocol Review

Validate:

* session establishment
* ratchet behavior
* key rotation
* identity verification
* device lifecycle

### Gate 3 — Storage Review

Verify:

* private keys never uploaded
* local storage encryption
* server stores ciphertext only
* media objects encrypted

### Gate 4 — Network Review

Verify:

* TLS 1.3
* certificate configuration
* WebSocket security
* WebRTC configuration
* push payload privacy

### Gate 5 — Negative Testing

Verify:

* modified ciphertext fails
* replay fails
* revoked device fails
* wrong identity fails
* malformed crypto objects fail

### Gate 6 — Penetration Testing

Perform external security testing covering:

* API
* authentication
* WebSocket
* mobile
* web
* storage
* cryptographic integration

---

# 154. Recommended Cryptographic Test Matrix

| Test                  | Android | iOS | Web |
| --------------------- | ------: | --: | --: |
| Identity generation   |       ✓ |   ✓ |   ✓ |
| Session establishment |       ✓ |   ✓ |   ✓ |
| Message encryption    |       ✓ |   ✓ |   ✓ |
| Message decryption    |       ✓ |   ✓ |   ✓ |
| Media encryption      |       ✓ |   ✓ |   ✓ |
| Media decryption      |       ✓ |   ✓ |   ✓ |
| Identity verification |       ✓ |   ✓ |   ✓ |
| Device revocation     |       ✓ |   ✓ |   ✓ |
| Replay protection     |       ✓ |   ✓ |   ✓ |
| Tamper detection      |       ✓ |   ✓ |   ✓ |
| Key rotation          |       ✓ |   ✓ |   ✓ |
| Recovery              |       ✓ |   ✓ |   ✓ |

---

# 155. Security Failure Examples

## Example A — Database Theft

```text
Attacker
   ↓
Database dump
   ↓
Ciphertext only
   ↓
No private keys
   ↓
Plaintext unavailable
```

---

## Example B — Object Storage Theft

```text
Attacker
   ↓
Encrypted media
   ↓
Media key unavailable
   ↓
Plaintext unavailable
```

---

## Example C — Ciphertext Modification

```text
Attacker
   ↓
Modify ciphertext
   ↓
AEAD verification
   ↓
FAIL
   ↓
Content rejected
```

---

## Example D — Device Revocation

```text
Device stolen
   ↓
User revokes device
   ↓
Server marks device revoked
   ↓
Sessions invalidated
   ↓
No new message access
```

---

# 156. Security Anti-Patterns

The following are prohibited.

### Anti-Pattern 1

```text
Encrypt everything with one master key.
```

### Anti-Pattern 2

```text
Store private keys in PostgreSQL.
```

### Anti-Pattern 3

```text
Encrypt messages on the server.
```

### Anti-Pattern 4

```text
Send plaintext through WebSocket.
```

### Anti-Pattern 5

```text
Put message text inside push notifications.
```

### Anti-Pattern 6

```text
Use Math.random() for security tokens.
```

### Anti-Pattern 7

```text
Disable TLS because E2EE exists.
```

### Anti-Pattern 8

```text
Reuse media encryption keys indefinitely.
```

### Anti-Pattern 9

```text
Ignore identity-key changes.
```

### Anti-Pattern 10

```text
Fall back to plaintext if decryption fails.
```

### Anti-Pattern 11

```text
Implement a custom version of Signal.
```

### Anti-Pattern 12

```text
Hardcode encryption keys into mobile/web bundles.
```

---

# 157. Recommended High-Level Architecture

```text
                         QUEPII CRYPTOGRAPHY
                                │
          ┌─────────────────────┼─────────────────────┐
          │                     │                     │
          ▼                     ▼                     ▼
    Device Identity       Secure Sessions       Secure Storage
          │                     │                     │
          ▼                     ▼                     ▼
     Identity Keys         Ratchet State        Local DB Keys
          │                     │
          ▼                     ▼
      Pre-Keys             Message Keys
                                │
                     ┌──────────┴──────────┐
                     ▼                     ▼
                Text Messages          Media Keys
                     │                     │
                     ▼                     ▼
                   E2EE                AEAD Media
                     │                     │
                     └──────────┬──────────┘
                                ▼
                         Ciphertext Only
                                │
                                ▼
                         Quepii Backend
```

---

# 158. Recommended Technology Direction

Subject to final library evaluation:

### Mobile

```text
React Native
+
native crypto bindings
+
platform secure storage
+
libsignal-compatible implementation
```

### Web

```text
Next.js
+
TypeScript
+
WebCrypto
+
WebAuthn
+
compatible audited E2EE implementation
```

### Backend

```text
Node.js / TypeScript
or
Java / Spring Boot
+
PostgreSQL
+
Redis
+
Object Storage
+
WebSocket
```

The backend is a cryptographic transport/storage layer rather than a plaintext message processor.

---

# 159. Important Library Selection Constraint

Before implementation, the engineering team MUST verify the current availability, maintenance status, API stability, platform support, and licensing of the selected Signal-compatible library.

The application MUST NOT assume that a similarly named library is automatically:

* official
* audited
* maintained
* secure
* production-ready

Library selection is an explicit engineering/security decision.

---

# 160. Cryptographic Migration Strategy

Cryptographic algorithms eventually become deprecated.

Quepii MUST support protocol migration.

Conceptually:

```text
Protocol v1
    ↓
Protocol v2
    ↓
Migration period
    ↓
v1 retired
```

Migration MUST define:

* supported versions
* negotiation
* downgrade protection
* existing-session behavior
* new-session behavior
* stored-message compatibility
* media compatibility

---

# 161. Emergency Key Rotation

If a cryptographic vulnerability is discovered:

```text
Vulnerability
      ↓
Incident classification
      ↓
Disable affected operation
      ↓
Rotate affected keys
      ↓
Force secure session re-establishment
      ↓
Patch clients
      ↓
Invalidate vulnerable sessions
      ↓
Audit
```

Emergency rotation procedures MUST be prepared before launch.

---

# 162. Security Incident Response

A cryptographic incident MUST preserve:

* audit events
* affected device identifiers
* protocol versions
* key-generation versions
* library versions
* timestamps
* security-relevant metadata

Do NOT collect plaintext message content solely for incident debugging unless a separate explicit privacy/legal process authorizes it.

---

# 163. Documentation Requirements

The repository MUST contain:

```text
PRODUCT_SPEC.md
THREAT_MODEL.md
CRYPTOGRAPHY_SPEC.md
DATABASE_SPEC.md
API_SPEC.md
SECURITY_SPEC.md
```

The cryptography document MUST be updated whenever cryptographic architecture changes.

---

# 164. Implementation Checklist

Before declaring E2EE complete:

### Identity

* [ ] Device identity generated locally
* [ ] Private key never uploaded
* [ ] Secure platform storage implemented
* [ ] Identity verification implemented
* [ ] Identity change detection implemented

### Sessions

* [ ] Audited protocol implementation selected
* [ ] Pre-key registration implemented
* [ ] One-time pre-key consumption implemented
* [ ] Session establishment tested
* [ ] Ratchet state protected
* [ ] Forward secrecy validated

### Messaging

* [ ] Every message encrypted
* [ ] Authentication verified
* [ ] Replay protection implemented
* [ ] Out-of-order delivery supported
* [ ] No plaintext server path exists

### Media

* [ ] Media encrypted before upload
* [ ] Unique media keys generated
* [ ] Media keys delivered through E2EE
* [ ] Object storage contains ciphertext only
* [ ] Large-file/chunk security validated

### Devices

* [ ] Device registration authenticated
* [ ] Device verification implemented
* [ ] Device revocation implemented
* [ ] Session invalidation implemented
* [ ] Multi-device behavior tested

### Push

* [ ] No plaintext notification content
* [ ] Notification privacy mode implemented
* [ ] Push tokens protected

### Storage

* [ ] Local database protected
* [ ] Private keys protected
* [ ] Server database stores ciphertext
* [ ] Object storage stores ciphertext
* [ ] Logs contain no secrets

### Security

* [ ] Negative tests complete
* [ ] Fuzzing complete
* [ ] Dependency audit complete
* [ ] Penetration test complete
* [ ] Cryptographic review complete

---

# 165. Definition of Cryptographic Done

The cryptography implementation is considered complete only when:

1. A new device can securely create its cryptographic identity.
2. A connection can establish an authenticated E2EE session.
3. Messages are encrypted before transmission.
4. The backend never needs plaintext to route/store messages.
5. Media is encrypted before upload.
6. Media keys are protected through the E2EE channel.
7. Message tampering is detected.
8. Replay attempts are rejected.
9. Device identity changes are detectable.
10. Devices can be revoked.
11. Session keys rotate according to the selected protocol.
12. Historical message protection is provided by the protocol's forward-secrecy properties.
13. Push notifications contain no sensitive plaintext.
14. Local keys are protected using platform capabilities.
15. Cryptographic failures fail closed.
16. No plaintext fallback exists.
17. Cross-platform interoperability is tested.
18. Security testing has been completed.
19. Dependencies have been reviewed.
20. The implementation has undergone dedicated security review.

---

# 166. Final Cryptographic Principle

Quepii MUST follow this model:

```text
TRUST THE ENDPOINT
        │
        ▼
MINIMIZE SERVER TRUST
        │
        ▼
AUTHENTICATE DEVICES
        │
        ▼
ESTABLISH SECURE SESSIONS
        │
        ▼
RATCHET KEYS
        │
        ▼
ENCRYPT BEFORE TRANSMISSION
        │
        ▼
STORE ONLY CIPHERTEXT
        │
        ▼
VERIFY BEFORE DECRYPTING
        │
        ▼
DELETE EPHEMERAL KEYS WHEN POSSIBLE
        │
        ▼
FAIL CLOSED
```

The central architectural invariant is:

> **Quepii clients encrypt and decrypt private content. The server transports, synchronizes, and stores ciphertext. The server does not possess the private cryptographic material required to read the conversation.**

E2EE is not a claim that Quepii can make users or endpoints invulnerable. It is a system design that minimizes trusted infrastructure and ensures that compromise of the network or backend does not, by itself, provide the attacker with the plaintext of protected conversations.
