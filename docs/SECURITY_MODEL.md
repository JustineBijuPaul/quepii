# Quepii Security Model

**Document:** `SECURITY_MODEL.md`
**Product:** Quepii
**Document Type:** Security Architecture & Threat Model
**Status:** Proposed
**Security Objective:** Protect user communications, identity, metadata, devices, stored data, and account access against unauthorized access and interception.

---

# 1. Purpose

This document defines the security model for Quepii.

Quepii is a privacy-focused communication platform designed primarily for two connected users. The application supports:

* 1-to-1 text messaging
* Voice notes
* Images
* Videos
* Documents
* Stickers
* Reactions
* Snaps
* Audio calls
* Video calls
* Social-media link sharing
* Push notifications
* Multi-device access
* Biometric application locking
* Web access

The security model is designed around one central principle:

> **The Quepii backend should transport and store encrypted communication data without requiring access to the plaintext communication content.**

The backend must not become a trusted reader of private conversations.

---

# 2. Security Philosophy

Quepii follows these principles:

1. **End-to-end encryption by default**
2. **Zero plaintext message storage on backend**
3. **Private keys remain on trusted user devices**
4. **Least privilege**
5. **Defense in depth**
6. **Secure by default**
7. **Minimize collected metadata**
8. **No custom cryptography**
9. **Explicit device verification**
10. **Short-lived authentication credentials**
11. **Key rotation**
12. **Replay protection**
13. **Strong server-side authorization**
14. **No sensitive information in logs**
15. **Encrypted media at rest**
16. **Encrypted communication in transit**
17. **Secure local storage**
18. **Secure deletion where technically possible**
19. **Fail closed**
20. **Security decisions must not depend on client-side controls alone**

---

# 3. Security Objective

The primary security objective is:

> An attacker who intercepts Quepii network traffic or obtains backend database/object-storage contents should not be able to read users' message or media plaintext without compromising an authorized endpoint or obtaining the required cryptographic keys.

The system must protect:

* Message contents
* Voice-note contents
* Images
* Videos
* Documents
* Snaps
* Call media
* Session keys
* Identity keys
* Authentication credentials
* Device credentials
* Local application data
* Connection invitations
* Push notification contents
* User account information
* Security settings
* Device authorization state

---

# 4. Security Scope

The security model covers:

```text
User
  |
  v
Quepii Client
  |
  +---- Local Key Storage
  |
  +---- E2EE Engine
  |
  +---- Local Database
  |
  +---- API
  |
  +---- WebSocket
  |
  +---- WebRTC
  |
  v
Quepii Backend
  |
  +---- Authentication
  +---- Connection Management
  +---- Message Routing
  +---- Encrypted Message Storage
  +---- Media Storage
  +---- Push Notifications
  +---- Presence
  +---- Call Signaling
  |
  v
Infrastructure
  |
  +---- PostgreSQL
  +---- Redis
  +---- Object Storage
  +---- TURN
  +---- Push Providers
```

---

# 5. Trust Boundaries

Quepii contains several security trust boundaries.

## 5.1 User ↔ Device

The device is assumed to be controlled by the legitimate user.

Threats include:

* Malware
* Rooted/jailbroken device
* Screen capture
* Malicious accessibility services
* Key extraction
* Physical access
* Compromised operating system

---

## 5.2 Client ↔ Backend

The backend is trusted for:

* Routing
* Authentication
* Authorization
* Connection state
* Delivery
* Rate limiting
* Metadata required for operation

The backend is **not trusted with communication plaintext**.

---

## 5.3 Backend ↔ Database

The database stores:

* Account records
* Device records
* Connection records
* Encrypted message envelopes
* Message metadata required for delivery
* Encrypted media references
* Security events

Sensitive content must remain encrypted.

---

## 5.4 Backend ↔ Object Storage

Object storage contains encrypted media objects.

The server should never need access to plaintext media.

---

## 5.5 Client ↔ Client

The clients are the trusted endpoints for E2EE.

Conceptually:

```text
User A
  |
  | plaintext
  v
Quepii Client A
  |
  | encrypt
  v
Encrypted Message
  |
  | Backend
  v
Encrypted Message
  |
  | decrypt
  v
Quepii Client B
  |
  | plaintext
  v
User B
```

The backend must not be able to perform the final decryption.

---

# 6. Threat Model

Quepii must assume that attackers may attempt to:

* Intercept network traffic
* Steal authentication tokens
* Compromise backend servers
* Read databases
* Read object storage
* Abuse APIs
* Forge connection requests
* Replay requests
* Manipulate encrypted messages
* Upload malicious files
* Enumerate accounts
* Abuse password-reset mechanisms
* Steal device sessions
* Access unlocked devices
* Extract local application data
* Compromise push notification channels
* Attack WebRTC signaling
* Abuse TURN infrastructure
* Perform denial-of-service attacks
* Exploit vulnerable dependencies
* Exploit backend authorization bugs
* Exploit mobile application vulnerabilities
* Exploit web application vulnerabilities
* Attempt social engineering
* Attempt account takeover
* Attempt metadata analysis

---

# 7. Security Assumptions

The system makes the following assumptions.

## 7.1 Operating System Security

Android, iOS, and supported browsers provide a functioning security boundary.

If the operating system is completely compromised, Quepii cannot guarantee confidentiality.

---

## 7.2 Endpoint Security

The user's device is assumed to be reasonably secure.

Quepii cannot guarantee protection if:

* The user installs malware
* The OS is compromised
* The device is rooted/jailbroken and compromised
* A malicious application can inspect memory
* An attacker controls the device

---

## 7.3 User Behavior

The user may intentionally share:

* Screenshots
* Photos
* Screen recordings
* Messages
* Exported media

Quepii cannot technically prevent an authorized user from photographing another screen using another device.

---

# 8. Security Goals

## 8.1 Confidentiality

Unauthorized parties must not read:

* Messages
* Voice notes
* Media
* Snaps
* Call contents

---

## 8.2 Integrity

Attackers must not be able to silently modify:

* Messages
* Media
* Session information
* Connection state
* Security-critical requests

---

## 8.3 Authentication

The system must verify:

* User identity
* Device identity
* Session validity
* Connection authorization

---

## 8.4 Authorization

Users must only access:

* Their own account
* Their own devices
* Their own conversation
* Authorized encrypted objects
* Authorized settings

---

## 8.5 Availability

Quepii should remain operational despite:

* Network interruptions
* Backend failures
* Temporary database failures
* Push notification failures
* Individual service failures

---

## 8.6 Forward Secrecy

Compromise of a current session key should not automatically expose the entire historical conversation.

The selected E2EE protocol must provide appropriate forward secrecy.

---

## 8.7 Post-Compromise Recovery

Where supported by the selected E2EE protocol, future communication should be able to recover security after temporary key compromise.

---

# 9. Security Architecture

The high-level architecture is:

```text
                   ┌───────────────────────┐
                   │       User A          │
                   └──────────┬────────────┘
                              │
                              v
                   ┌───────────────────────┐
                   │    Quepii Client A    │
                   │                       │
                   │ Identity Keys         │
                   │ Session Keys          │
                   │ E2EE Engine            │
                   │ Secure Storage        │
                   └──────────┬────────────┘
                              │
                         TLS / HTTPS
                              │
                              v
                   ┌───────────────────────┐
                   │    Quepii Backend     │
                   │                       │
                   │ Auth                  │
                   │ API                   │
                   │ WebSocket             │
                   │ Connection Manager    │
                   │ Message Router        │
                   │ Push Service          │
                   │ Call Signaling        │
                   └───────┬───────┬───────┘
                           │       │
                  ┌────────┘       └────────┐
                  v                         v
          ┌──────────────┐          ┌───────────────┐
          │ PostgreSQL   │          │ Object Storage│
          └──────────────┘          └───────────────┘
                  │                         │
                  │ encrypted data         │ encrypted blobs
                  │                         │
                  └──────────┬──────────────┘
                             │
                             v
                   ┌───────────────────────┐
                   │    Quepii Client B    │
                   │                       │
                   │ E2EE Engine            │
                   │ Identity Keys         │
                   │ Session Keys          │
                   │ Secure Storage        │
                   └───────────────────────┘
```

---

# 10. End-to-End Encryption Model

Quepii must use an established and reviewed E2EE protocol.

## 10.1 No Custom Cryptography

Quepii must not implement its own:

* Key exchange algorithm
* Encryption algorithm
* Ratchet
* Signature scheme
* Authentication protocol
* Random-number generator
* Key derivation algorithm

The implementation should use a mature, security-reviewed protocol/library appropriate for the supported platforms.

A Signal-style protocol architecture is the preferred reference model for 1-to-1 asynchronous communication.

The exact implementation must be documented separately in:

```text
CRYPTOGRAPHY_SPEC.md
```

---

# 11. Cryptographic Identity

Each device must have cryptographic identity material.

Conceptually:

```text
Account
   |
   +---- Device A
   |       |
   |       +---- Identity Key
   |       +---- Session Keys
   |       +---- Prekeys
   |
   +---- Device B
           |
           +---- Identity Key
           +---- Session Keys
           +---- Prekeys
```

Private identity keys:

* Must be generated on the client
* Must never be uploaded as plaintext
* Must be protected using platform secure storage
* Must not appear in logs
* Must not be transmitted to the backend

---

# 12. Device Identity

Every Quepii installation is treated as a separate cryptographic device.

Example:

```text
Account
 ├── Device 1 — Android
 ├── Device 2 — iPhone
 └── Device 3 — Web
```

Each device has its own:

* Device identifier
* Identity key
* Session state
* Push credentials
* Authorization state

---

# 13. Device Verification

Users should be able to verify the cryptographic identity of their partner's devices.

Possible mechanisms include:

* Safety-number style verification
* QR verification
* Short authentication string
* Trusted device approval

The application should clearly distinguish:

```text
Verified Device
```

from:

```text
Unverified Device
```

---

# 14. Connection Security

The Quepii connection model is intentionally restrictive.

The system must enforce:

```text
Account A
    |
    +---- exactly one active partner
```

A user already connected to another account cannot create another active relationship.

This rule must be enforced by the backend database and transaction layer.

It must not depend only on frontend validation.

---

# 15. Connection Invitation Security

Connection links and QR codes must contain high-entropy, short-lived invitation credentials.

Invitation tokens must:

* Be cryptographically random
* Be single-use
* Have an expiration time
* Be revocable
* Be rate limited
* Be invalid after successful connection
* Not expose private account information

Example:

```text
https://que.../connect/<opaque-random-token>
```

The token must not contain:

```text
user_id=123
email=user@example.com
phone=...
```

in plaintext.

---

# 16. Connection Authorization

Accepting a connection must require explicit user interaction.

The server must verify:

```text
Invitation exists
        AND
Invitation not expired
        AND
Invitation not used
        AND
Requester authenticated
        AND
Recipient authenticated
        AND
Both accounts eligible
        AND
Neither account already connected
```

The connection operation must be atomic.

---

# 17. Authentication

Authentication must be separated from E2EE identity.

A user may authenticate using mechanisms such as:

* Email
* Phone
* Passkey
* Password
* OAuth where explicitly supported

The exact authentication mechanism should be specified in the authentication design.

Authentication proves:

> "This client is authorized to operate this account."

E2EE identity proves:

> "This device possesses the cryptographic identity associated with the conversation."

These must not be treated as the same thing.

---

# 18. Session Security

Access tokens must:

* Be short-lived
* Be rotated where appropriate
* Be revocable
* Be bound to the correct account/device
* Never appear in URLs
* Never appear in logs

Refresh tokens must:

* Be securely stored
* Be rotated
* Be revoked on device logout/revocation
* Have replay detection

---

# 19. Token Storage

## Android

Use:

* Android Keystore
* Encrypted local storage
* Biometric-backed protection where available

## iOS

Use:

* Keychain
* Secure Enclave where appropriate
* LocalAuthentication

## Web

Use:

* Secure browser storage architecture
* HttpOnly/Secure/SameSite cookies where cookie-based authentication is selected
* WebCrypto for cryptographic operations
* Avoid persistent plaintext access tokens in `localStorage`

---

# 20. Message Security

Messages must be encrypted before leaving the sender's trusted client.

```text
Plaintext
   |
   v
E2EE Encryption
   |
   v
Ciphertext
   |
   v
TLS
   |
   v
Backend
```

The backend receives:

```text
Ciphertext
+
Routing metadata
+
Delivery metadata
```

not:

```text
Plaintext message
```

---

# 21. Message Integrity

Every encrypted message must have authenticated integrity protection.

An attacker modifying ciphertext should cause decryption/authentication failure.

The client must never display unauthenticated decrypted content.

---

# 22. Replay Protection

The system must prevent an attacker from replaying an old encrypted message as a new message.

Protection should include appropriate:

* Message identifiers
* Session counters
* Ratchet state
* Nonces
* Timestamps where appropriate
* Protocol-level replay protection

The cryptographic protocol must define the authoritative mechanism.

---

# 23. Message Ordering

The backend may deliver messages out of order due to:

* Network conditions
* Offline delivery
* Device reconnection
* Multi-device synchronization

The client must handle:

* Duplicate messages
* Delayed messages
* Missing messages
* Reordered messages

without compromising cryptographic state.

---

# 24. Media Security

Media must never be uploaded to object storage as plaintext.

Required flow:

```text
Photo / Video / File
        |
        v
Generate random media key
        |
        v
Encrypt media locally
        |
        v
Upload encrypted blob
        |
        v
Store encrypted media
        |
        v
Send media metadata/key through E2EE message
```

The backend should only see the encrypted blob.

---

# 25. Media Encryption Keys

Each media object should use a cryptographically random content-encryption key.

Do not reuse a single global media key.

Conceptually:

```text
Media A → Key A
Media B → Key B
Media C → Key C
```

The media key is then transported to the recipient through the established E2EE channel.

---

# 26. Media Integrity

Encrypted media must use authenticated encryption.

The client must reject:

* Modified ciphertext
* Invalid authentication tags
* Unexpected file structure
* Invalid media metadata

---

# 27. Media Metadata

Quepii should minimize metadata stored about media.

Avoid storing unnecessary:

* Original filename
* GPS coordinates
* Camera metadata
* EXIF information
* Device information

unless explicitly required by the product.

Where possible:

```text
Strip EXIF
Remove GPS
Normalize metadata
Encrypt content
```

---

# 28. Object Storage Security

Object storage must be private.

Requirements:

* No public buckets
* No public object URLs
* No anonymous read access
* Short-lived access where server-generated access is required
* Encryption at rest
* Access logging
* Least-privilege service accounts

Prefer opaque object identifiers.

---

# 29. Signed Media Access

If the backend generates temporary object-storage access URLs:

* URLs must be short-lived
* URLs must be scoped to a specific object
* URLs must not provide broad bucket access
* URLs must not be reusable indefinitely

The encrypted object remains unreadable without the corresponding media key.

---

# 30. Voice Notes

Voice notes follow the same model as media.

```text
Audio Recording
      |
      v
Encrypt
      |
      v
Upload Ciphertext
      |
      v
E2EE Message containing media key
```

The backend must never receive plaintext audio.

---

# 31. Snap Security

Snaps may have:

* Expiration
* One-time view
* View state
* Optional screenshot warnings

The backend should enforce expiration where possible.

However:

> Expiration cannot guarantee that a recipient did not copy the content before expiration.

A user may:

* Screenshot
* Screen-record
* Photograph the screen
* Use another device

Therefore snap expiration is a product behavior, not an absolute security guarantee.

---

# 32. Call Security

Audio and video calls use WebRTC.

The architecture should use:

* DTLS
* SRTP
* Secure signaling
* Authentication
* Call authorization
* Short-lived call sessions

TURN servers may relay encrypted WebRTC traffic.

TURN must not terminate application-level media encryption.

---

# 33. Call Signaling Security

Call signaling must be authenticated.

A caller must only be able to initiate calls to an authorized connected partner.

Signaling messages must not allow:

* Arbitrary peer injection
* Call hijacking
* Unauthorized call termination
* Session manipulation

---

# 34. WebRTC Privacy

Direct peer-to-peer WebRTC connections can expose network information such as IP addresses to the communicating peers depending on the connection configuration.

If hiding peer network addresses is a product requirement:

```text
Client A
   |
   v
TURN Relay
   |
   v
Client B
```

should be preferred where technically appropriate.

This introduces additional infrastructure cost and latency.

---

# 35. Push Notification Security

Push notifications must not contain sensitive plaintext message content by default.

Avoid:

```text
"John: I love you ❤️"
```

Prefer:

```text
"New message"
```

or:

```text
"New message from your partner"
```

The actual encrypted content is retrieved and decrypted by the client.

Push providers must not receive message plaintext.

---

# 36. Database Security

PostgreSQL must use:

* Private network access
* TLS
* Strong authentication
* Least-privilege roles
* Encryption at rest
* Backup encryption
* Auditing
* Connection limits
* Query monitoring

Application database credentials must not be hardcoded.

---

# 37. Database Authorization

The application must enforce authorization at the service layer.

A request such as:

```http
GET /messages/{messageId}
```

must verify:

```text
Authenticated user
        |
        v
Authorized device
        |
        v
Message belongs to authorized conversation
```

Never trust:

```text
messageId
userId
conversationId
```

provided by the client.

---

# 38. IDOR Protection

Every object endpoint must be tested against insecure direct object references.

Example attack:

```text
GET /messages/message-123
```

The attacker changes:

```text
message-123
```

to:

```text
message-124
```

The server must deny access if the object does not belong to the authenticated user's authorized conversation.

---

# 39. API Security

All API endpoints must implement:

* Authentication
* Authorization
* Input validation
* Output filtering
* Rate limiting
* Request size limits
* Error normalization
* Audit logging where appropriate

---

# 40. Input Validation

Never trust client input.

Validate:

* Types
* Length
* Format
* Encoding
* IDs
* URLs
* File metadata
* Pagination values
* Enum values
* JSON structure

Reject unexpected fields where appropriate.

---

# 41. Injection Protection

Backend code must protect against:

* SQL injection
* NoSQL injection
* Command injection
* LDAP injection if applicable
* Template injection
* Header injection
* XSS
* SSRF

Use:

* Parameterized queries
* Safe ORM/query builders
* Output encoding
* Strict URL validation
* Allowlists

---

# 42. SSRF Protection

Quepii may process URLs for social-media previews.

URL fetching is a high-risk SSRF surface.

The server must prevent access to:

```text
127.0.0.1
localhost
10.0.0.0/8
172.16.0.0/12
192.168.0.0/16
169.254.169.254
IPv6 private ranges
Internal DNS names
Cloud metadata endpoints
```

URL fetchers should use:

* Domain allow/deny rules
* DNS rebinding protection
* IP validation
* Redirect validation
* Timeouts
* Response size limits
* Content-type restrictions

---

# 43. File Upload Security

Uploads must be treated as untrusted.

Security controls:

* File size limits
* MIME validation
* Magic-byte validation
* Filename sanitization
* Extension validation
* Malware scanning where appropriate
* Image decompression limits
* Archive restrictions
* Content-type validation

The original filename must never become a trusted filesystem path.

---

# 44. File Path Security

Never construct filesystem paths directly from user input.

Bad:

```text
/uploads/${filename}
```

Use opaque identifiers:

```text
objects/<random-object-id>
```

---

# 45. Rate Limiting

Rate limits must protect:

* Login
* Registration
* OTP requests
* Password resets
* Passkey registration
* Connection invitations
* Connection acceptance
* Message sending
* Media uploads
* Call initiation
* API requests
* WebSocket connections
* Push registration

Rate limiting must exist server-side.

---

# 46. Abuse Prevention

The platform should detect abnormal behavior without inspecting message plaintext.

Possible signals:

* Excessive connection invitations
* Repeated failed authentication
* Excessive API requests
* Upload abuse
* Device churn
* Token replay
* Unusual login patterns

The system should avoid unnecessary collection of sensitive behavioral metadata.

---

# 47. Account Takeover Protection

Protection should include:

* Strong authentication
* Passkeys where supported
* MFA where appropriate
* Device verification
* Session management
* Refresh-token rotation
* Login notifications
* Device revocation
* Suspicious-login detection

---

# 48. Device Revocation

Users must be able to revoke a device.

Example:

```text
Settings
  ↓
Security
  ↓
Devices
  ↓
Android Phone
  ↓
Revoke
```

After revocation:

* Access tokens become invalid
* Refresh tokens become invalid
* Realtime sessions terminate
* Future message delivery to the device stops
* New cryptographic sessions should be established as appropriate

---

# 49. Key Revocation

If a device is compromised:

```text
Device Revoked
       |
       v
Stop future trust
       |
       v
Rotate relevant cryptographic state
       |
       v
Re-establish secure sessions
```

Historical messages already available on the compromised device cannot be magically removed from that device.

---

# 50. Multi-Device Security

Every device must have separate cryptographic identity material.

Example:

```text
Account A

 ├── Android
 │     └── Identity Key A1
 │
 ├── iPhone
 │     └── Identity Key A2
 │
 └── Web
       └── Identity Key A3
```

Messages must be encrypted for all authorized recipient devices using the selected E2EE protocol's multi-device model.

---

# 51. Web Security

The web client must implement:

* HTTPS
* HSTS
* CSP
* Secure cookies where applicable
* SameSite protection
* CSRF protection where cookie-based state is used
* XSS prevention
* Trusted Types where practical
* Strict dependency management
* WebCrypto
* WebAuthn/passkeys where supported

---

# 52. Content Security Policy

The web application should implement a restrictive CSP.

Avoid:

```text
unsafe-inline
unsafe-eval
```

unless a documented technical exception exists.

Third-party scripts should be minimized.

---

# 53. Cross-Site Request Forgery

If browser authentication uses cookies, state-changing requests must implement CSRF protection.

Use:

* SameSite cookies
* CSRF tokens
* Origin validation

as appropriate.

---

# 54. Cross-Site Scripting

User-generated content must never be inserted into the DOM unsafely.

Never directly render:

```javascript
dangerouslySetInnerHTML
```

with untrusted user content unless it is strictly sanitized.

---

# 55. Mobile Application Security

The mobile clients should use platform security mechanisms.

Security controls include:

* Android Keystore
* iOS Keychain
* Secure Enclave where applicable
* Biometric authentication
* Secure local storage
* Screen privacy
* Debug build restrictions
* Release signing
* Certificate validation
* Root/jailbreak detection as defense in depth

Root/jailbreak detection must never be treated as a complete security boundary.

---

# 56. Application Lock

Quepii should support application locking.

Possible mechanisms:

* Fingerprint
* Face ID
* Device PIN
* Passcode

The app lock should protect access to local application content.

The cryptographic keys should be protected separately from ordinary UI state.

---

# 57. Biometric Security

Biometrics should unlock a locally protected secret rather than directly becoming the E2EE key.

Conceptually:

```text
Biometric
    |
    v
Platform Secure Hardware
    |
    v
Unlock Key Encryption Key
    |
    v
Encrypted Local Quepii Key Material
```

---

# 58. Background Privacy

When Quepii moves to the background:

* Sensitive screens should be obscured
* App switcher previews should be protected where supported
* Sensitive notification content should not appear
* Application lock may activate
* Encryption keys should remain protected

---

# 59. Screenshot Protection

Android provides stronger controls for restricting screenshots than the web and iOS in some circumstances.

Quepii may use platform-supported screenshot protections where appropriate.

However:

> Screenshot prevention cannot be guaranteed across every platform or device.

External cameras cannot be prevented.

---

# 60. Face-Down Privacy Mode

A face-down trigger may be implemented as a privacy convenience if platform APIs permit.

Possible behavior:

```text
App active
    ↓
Device placed face-down
    ↓
Privacy overlay / app lock
```

This must be treated as:

> Convenience privacy protection

and not as a guaranteed security mechanism.

Platform limitations must be documented.

---

# 61. Local Database Security

The local database may contain:

* Encrypted messages
* Encrypted media references
* Conversation metadata
* Delivery state
* Cached application state

Sensitive local data must be encrypted.

The encryption key must be protected by platform secure storage.

---

# 62. Local Cache Security

Avoid storing plaintext sensitive content in:

* Logs
* Temporary files
* Crash dumps
* Clipboard history
* Browser local storage
* Unprotected caches
* Analytics payloads

---

# 63. Clipboard Security

Quepii should minimize sensitive clipboard usage.

If the user copies sensitive information, the application should consider:

* Clipboard expiration where platform-supported
* Warnings for sensitive content
* Avoiding automatic clipboard persistence

---

# 64. Logging Security

Never log:

* Message plaintext
* Media plaintext
* Encryption keys
* Authentication tokens
* Refresh tokens
* Passwords
* OTPs
* Recovery codes
* Private keys
* Session secrets

Bad:

```text
message=I love you
token=eyJ...
```

Good:

```text
message_id=...
event=message_delivery_failed
```

---

# 65. Crash Reporting

Crash reports must be scrubbed.

Do not include:

* Message contents
* Media contents
* Encryption keys
* Tokens
* Personal communication

Sensitive values must be redacted before external crash reporting.

---

# 66. Analytics Privacy

Product analytics must not collect message contents.

Avoid collecting unnecessary:

* Conversation text
* Media
* Contact lists
* Exact message content
* Sensitive behavioral data

Analytics should use anonymized or pseudonymous identifiers where possible.

---

# 67. Security Audit Logging

Security events should be recorded.

Examples:

```text
LOGIN_SUCCESS
LOGIN_FAILURE
DEVICE_REGISTERED
DEVICE_REVOKED
SESSION_REVOKED
CONNECTION_CREATED
CONNECTION_REJECTED
PASSWORD_CHANGED
PASSKEY_REGISTERED
SECURITY_SETTING_CHANGED
```

Security logs must not contain plaintext communication.

---

# 68. Audit Log Integrity

Security logs should be:

* Append-oriented
* Access controlled
* Tamper-evident where practical
* Retained according to documented policy

Logs should not become a second database of sensitive user content.

---

# 69. Secrets Management

Secrets must not be stored in source code.

Examples:

* Database credentials
* JWT signing keys
* API keys
* TURN credentials
* Cloud credentials
* Push provider secrets
* Encryption-service credentials

Use a dedicated secret-management system.

---

# 70. Environment Isolation

Maintain separate:

```text
Development
Staging
Production
```

Production credentials must never be reused in development.

Production databases must never be copied into developer machines without explicit security controls and data sanitization.

---

# 71. Production Access

Production access must follow least privilege.

Recommended controls:

* MFA
* Role-based access
* Short-lived credentials
* Audit logging
* SSH restrictions
* Bastion/private access
* No shared accounts

---

# 72. Infrastructure Security

Infrastructure should use:

* Private networks
* Firewalls/security groups
* TLS
* Restricted database access
* Restricted Redis access
* Private object storage
* Load balancer/WAF where appropriate
* Secret management
* Centralized logging
* Monitoring

---

# 73. Redis Security

Redis may contain:

* Presence
* Temporary sessions
* Rate limits
* WebSocket state
* Ephemeral call state

Redis must not become a plaintext message store.

Require:

* Authentication
* TLS where supported
* Private networking
* Access restrictions
* Expiration policies

---

# 74. WebSocket Security

Every WebSocket connection must be authenticated.

The server must verify:

```text
Connection token
        ↓
Account
        ↓
Device
        ↓
Conversation authorization
```

The server must reject unauthorized subscriptions.

---

# 75. WebSocket Message Validation

WebSocket messages must undergo the same validation as REST requests.

Never assume WebSocket traffic is trusted merely because a connection was authenticated.

---

# 76. Connection State Security

The server must maintain authoritative connection state.

Example:

```text
NONE
  ↓
INVITED
  ↓
PENDING
  ↓
CONNECTED
```

Invalid transitions must be rejected.

Example:

```text
CONNECTED → CONNECTED
```

must not create a second relationship.

---

# 77. Transactional Connection Enforcement

The database must enforce the one-partner invariant.

The implementation should protect against:

```text
Request A ─┐
           ├── race condition
Request B ─┘
```

Both requests attempting to connect the same account simultaneously.

Use appropriate:

* Unique constraints
* Transactions
* Row locks
* Serializable operations where required

---

# 78. Deep-Link Security

Connection links must be protected against:

* Token leakage
* Referrer leakage
* Screenshots
* Logs
* Browser history exposure where possible

Invitation tokens must expire quickly.

---

# 79. URL Security

User-supplied URLs must be treated as untrusted.

For social-media previews:

```text
User URL
   ↓
Validate
   ↓
Normalize
   ↓
Restrict protocols
   ↓
Prevent SSRF
   ↓
Fetch safely
```

Only:

```text
https://
```

should normally be accepted.

---

# 80. Dependency Security

The project must maintain dependency security.

Controls:

* Lock files
* Automated dependency scanning
* Vulnerability monitoring
* Software composition analysis
* Regular updates
* Review of transitive dependencies
* Removal of unused packages

---

# 81. Supply Chain Security

Build security should include:

* Protected source repository
* Signed releases where practical
* CI authentication
* Secret scanning
* Dependency scanning
* Artifact integrity
* Restricted build permissions

---

# 82. CI/CD Security

CI/CD pipelines must:

* Never print secrets
* Use short-lived credentials
* Restrict production deployment
* Require approval for sensitive deployments
* Run security tests
* Scan dependencies
* Scan containers
* Verify build artifacts

---

# 83. Container Security

If containers are used:

* Run as non-root
* Use minimal base images
* Pin dependencies
* Scan images
* Drop unnecessary Linux capabilities
* Read-only filesystem where practical
* Restrict network access

---

# 84. API Error Security

Errors must not expose:

* SQL queries
* Stack traces
* Internal IPs
* Secrets
* Database structure
* File paths
* Cryptographic details

Production responses should be generic.

---

# 85. Authentication Error Handling

Avoid account enumeration.

Bad:

```text
Email does not exist
```

Prefer:

```text
If an account exists, instructions have been sent.
```

where appropriate.

---

# 86. Password Security

If passwords are supported:

* Never store plaintext passwords
* Use a modern password hashing algorithm
* Use unique salts
* Apply appropriate work factors
* Rate limit authentication attempts

Passwords must never be used as E2EE keys directly.

---

# 87. Passkeys

Passkeys/WebAuthn should be considered for account authentication.

Passkeys provide strong phishing resistance and avoid server-side password storage.

However:

> Account authentication and E2EE key management remain separate security systems.

---

# 88. Recovery Security

Account recovery is one of the highest-risk areas.

Recovery must not silently give an attacker access to historical E2EE content.

If recovery changes device cryptographic identity:

```text
Account recovery
      ↓
New device identity
      ↓
Existing sessions remain separate
      ↓
Explicit device reauthorization
```

The exact recovery model must be defined in `CRYPTOGRAPHY_SPEC.md`.

---

# 89. Key Backup

If encrypted key backup is supported:

* The backup must itself be strongly encrypted
* Server must not possess the user's plaintext key
* Recovery credentials must be protected
* Backup compromise must not automatically reveal keys

Possible model:

```text
User recovery secret
        ↓
Key derivation
        ↓
Backup encryption key
        ↓
Encrypted key backup
```

---

# 90. Server Compromise Model

Assume the backend may eventually be compromised.

An attacker could potentially obtain:

* Database records
* Encrypted messages
* Encrypted media
* Metadata
* Account records
* Session information
* Infrastructure secrets depending on compromise depth

The architecture should ensure that database compromise alone does not reveal communication plaintext.

---

# 91. Server Administrator Threat

Backend administrators must not automatically have access to:

* Messages
* Media
* Voice notes
* Call content
* Private keys

Administrative tools should expose metadata only when operationally required.

---

# 92. Database Dump Threat

If an attacker obtains:

```text
postgres.sql
```

the dump should contain encrypted message payloads rather than plaintext communication.

---

# 93. Object Storage Dump Threat

If an attacker obtains the complete object-storage bucket:

```text
media/
 ├── object-a
 ├── object-b
 └── object-c
```

the objects should remain encrypted.

The attacker must still require the appropriate E2EE media keys.

---

# 94. TLS Security

All network traffic must use modern TLS.

This includes:

* Mobile → API
* Web → API
* WebSocket
* Client → object storage
* Backend → database
* Backend → Redis
* Backend → push services
* Backend → TURN/signaling infrastructure

---

# 95. TLS Does Not Replace E2EE

TLS protects:

```text
Client ↔ Server
```

E2EE protects:

```text
Client A ↔ Client B
```

Both are required.

---

# 96. Certificate Validation

Clients must use standard platform certificate validation.

Custom certificate pinning should only be introduced after careful operational analysis because incorrect pinning can cause outages.

---

# 97. Network Interception Threat

If an attacker controls a network:

```text
Wi-Fi attacker
      |
      v
Encrypted TLS traffic
```

they should not be able to read message plaintext.

Even if TLS were terminated at the backend, E2EE ciphertext should remain encrypted.

---

# 98. Malicious Backend Threat

The backend should not be capable of silently reading historical messages if it follows the intended architecture.

A malicious backend may still attempt:

* Fake key distribution
* Metadata manipulation
* Message suppression
* Delivery delays
* Connection manipulation

Therefore device identity verification is important.

---

# 99. Key Transparency

For stronger protection against malicious key substitution, Quepii may eventually implement a key-transparency mechanism.

Potential goals:

* Detect unexpected identity-key changes
* Detect malicious key replacement
* Allow users to verify partner identity
* Provide auditable key history

This is an advanced feature and should not be implemented using an ad-hoc design.

---

# 100. Metadata Security

E2EE does not automatically hide all metadata.

The server may still know some combination of:

* Account identifiers
* Connection relationship
* Message timestamps
* Message sizes
* Delivery status
* IP addresses
* Device information
* Push tokens
* Login events

Quepii should minimize this metadata.

---

# 101. Metadata Minimization

Only collect metadata required for:

* Delivery
* Authentication
* Security
* Reliability
* Abuse prevention
* Product functionality

Do not collect data simply because it is technically available.

---

# 102. IP Address Handling

IP addresses should be treated as sensitive infrastructure data.

Use them only where operationally necessary.

Retention should be minimized according to the documented privacy policy and legal requirements.

---

# 103. Presence Privacy

Presence information should be minimized.

Possible states:

```text
ONLINE
OFFLINE
LAST_SEEN
TYPING
RECORDING
CALLING
```

The product should explicitly determine which states are visible.

---

# 104. Typing Indicator Privacy

Typing indicators should not be persisted unnecessarily.

They should be treated as ephemeral realtime events.

---

# 105. Security Against Message Metadata Leakage

Avoid including plaintext in:

* Push notifications
* URLs
* Logs
* Analytics
* Error reports
* Monitoring
* Crash reports

---

# 106. Threat: Stolen Device

If a device is stolen while locked:

Protection should depend on:

* Device OS security
* Quepii app lock
* Secure key storage
* Biometric authentication
* Token protection

Users should be able to remotely revoke the stolen device.

---

# 107. Threat: Unlocked Stolen Device

If the attacker obtains an unlocked device:

Quepii cannot guarantee confidentiality.

Additional controls can reduce exposure:

* App lock
* Automatic lock timeout
* Background privacy screen
* Biometric reauthentication
* Sensitive-content protection

---

# 108. Threat: Rooted/Jailbroken Device

Root/jailbreak detection may identify suspicious environments.

Possible response:

```text
Warning
Restricted mode
Require reauthentication
Disable sensitive features
```

This must be a defense-in-depth feature.

It is not a guarantee against compromise.

---

# 109. Threat: Malicious Browser Extension

Web Quepii cannot fully protect plaintext displayed in a browser controlled by malicious extensions.

Users should be warned that browser security is part of the endpoint trust model.

---

# 110. Threat: Browser DevTools

A technically capable attacker with control over the user's browser session may inspect:

* DOM
* JavaScript state
* Memory
* Network requests

E2EE cannot protect plaintext from the authorized endpoint after decryption.

---

# 111. Threat: Screenshot

Possible controls:

* Android secure-window flags
* iOS privacy techniques where available
* App switcher privacy
* Screenshot detection where platform-supported

None provide absolute protection.

---

# 112. Threat: Screen Recording

Screen recording cannot be universally prevented across all platforms.

Quepii should not claim:

> "Screenshots are impossible."

Instead:

> "Quepii applies platform-supported privacy protections."

---

# 113. Threat: Replay Attack

Replay attacks must be prevented through:

* Cryptographic message counters
* Session state
* Unique message identifiers
* Server-side deduplication
* Protocol-level replay protection

---

# 114. Threat: Token Theft

Mitigations:

* Short-lived access tokens
* Refresh-token rotation
* Secure storage
* Device binding where practical
* Session revocation
* Suspicious reuse detection

---

# 115. Threat: CSRF

For cookie-authenticated web APIs:

* SameSite cookies
* CSRF tokens
* Origin checks
* Secure cookie flags

must be implemented.

---

# 116. Threat: XSS

Mitigations:

* Framework escaping
* CSP
* Trusted Types where practical
* No unsafe HTML rendering
* Sanitization of rich content
* Dependency security

---

# 117. Threat: SQL Injection

Use:

* Parameterized queries
* Safe ORM/query builder
* Input validation
* Least-privilege database users

Never concatenate user input into SQL.

---

# 118. Threat: SSRF

Social link previews are a primary SSRF surface.

The preview service must:

* Validate URL
* Resolve DNS safely
* Reject private IPs
* Revalidate after redirects
* Limit response size
* Restrict protocols
* Apply timeouts

---

# 119. Threat: Malicious Media

Media processing libraries are attack surfaces.

Where possible:

* Process media in isolated workers
* Apply resource limits
* Update codecs regularly
* Sandbox dangerous processing
* Never trust MIME type alone

---

# 120. Threat: Denial of Service

Controls:

* Rate limiting
* Request size limits
* Connection limits
* Queue limits
* Upload quotas
* Timeout policies
* WAF/rate limiting where appropriate
* Resource isolation

---

# 121. Threat: Account Enumeration

Do not expose unnecessary information through:

* Registration
* Connection lookup
* Password reset
* Login
* Public profiles

Use generic responses where appropriate.

---

# 122. Threat: Invitation Brute Force

Connection tokens must have sufficient entropy.

A token should be practically impossible to guess.

Additional protections:

* Expiration
* Single use
* Rate limits
* Attempt limits

---

# 123. Threat: Race Conditions

Security-sensitive operations must be transactional.

Examples:

* Connecting partners
* Revoking devices
* Accepting invitations
* Changing security settings
* Rotating sessions
* Updating authorization

---

# 124. Threat: Privilege Escalation

Backend authorization must use server-side role checks.

Never trust:

```json
{
  "role": "admin"
}
```

provided by the client.

---

# 125. Threat: Horizontal Privilege Escalation

User A must never access:

```text
User B's conversation
User B's media
User B's device
User B's settings
```

even if User A knows the relevant object ID.

---

# 126. Threat: Vertical Privilege Escalation

Ordinary users must never obtain:

* Admin functions
* Internal APIs
* Debug endpoints
* Infrastructure credentials
* Other tenants' data

---

# 127. Admin Security

Administrative access must use:

* Strong authentication
* MFA
* RBAC
* Least privilege
* Audit logging
* Session expiration
* Restricted network access

---

# 128. Internal Tool Security

Support tools must not expose message plaintext.

Support staff should see operational metadata such as:

```text
User ID
Device ID
Account status
Connection status
Delivery status
```

but not private communication.

---

# 129. Security Monitoring

Monitor for:

* Authentication anomalies
* Token replay
* Excessive failures
* Connection abuse
* API abuse
* Upload abuse
* Database anomalies
* Infrastructure anomalies
* Suspicious admin activity

---

# 130. Security Alerting

High-severity events should trigger alerts.

Examples:

```text
Repeated admin authentication failures
Database credential misuse
Unexpected production access
Large data export
Unusual token reuse
Abnormal API traffic
Object-storage access anomaly
```

---

# 131. Incident Response

The project must maintain an incident response procedure.

Minimum process:

```text
Detection
   ↓
Triage
   ↓
Containment
   ↓
Investigation
   ↓
Eradication
   ↓
Recovery
   ↓
Post-incident review
```

---

# 132. Key Compromise Incident

If cryptographic keys are suspected to be compromised:

1. Identify affected device
2. Revoke device
3. Stop future delivery
4. Rotate relevant sessions
5. Re-establish trusted sessions
6. Notify affected users when appropriate
7. Preserve security evidence
8. Document incident

---

# 133. Credential Compromise Incident

If account credentials are compromised:

1. Revoke active sessions
2. Revoke suspicious devices
3. Reset authentication credentials
4. Require reauthentication
5. Review device list
6. Review security events
7. Re-establish trusted devices

---

# 134. Database Compromise Incident

If the database is compromised:

1. Isolate affected infrastructure
2. Rotate database credentials
3. Rotate infrastructure secrets
4. Investigate access
5. Verify E2EE ciphertext remains intact
6. Review metadata exposure
7. Determine affected users
8. Restore trusted infrastructure
9. Conduct post-incident review

---

# 135. Object Storage Compromise

If object storage is compromised:

1. Revoke compromised credentials
2. Rotate access credentials
3. Inspect object access logs
4. Verify media remains encrypted
5. Determine affected metadata
6. Restore access controls

---

# 136. Secure Deletion

Deletion must distinguish:

```text
Application deletion
```

from:

```text
Physical media destruction
```

Deleting a database row does not guarantee immediate physical destruction from backups, replicas, caches, or storage systems.

Retention and deletion behavior must be documented.

---

# 137. Account Deletion

Account deletion should:

* Disable authentication
* Revoke devices
* Revoke sessions
* Remove or anonymize account data according to policy
* Delete server-side encrypted content where applicable
* Remove object-storage objects
* Handle backups according to retention policy

---

# 138. Conversation Deletion

Conversation deletion must define whether deletion means:

* Hide locally
* Delete local plaintext
* Delete ciphertext
* Delete server copy
* Delete media
* Delete from all devices

These behaviors must be explicit in the product.

---

# 139. Message Deletion

"Delete for me" and "delete for everyone" must be treated differently.

The system must document:

* What happens on sender device
* What happens on recipient device
* What happens on server
* What happens in backups
* What happens to notifications

---

# 140. Security and Backups

Backups must be encrypted.

Database backups must not expose:

* Plaintext messages
* Private keys
* Authentication secrets

Because communication data is already E2EE, database backups should primarily contain ciphertext for message content.

---

# 141. Backup Access Control

Backups must have:

* Separate credentials
* Restricted access
* Encryption
* Retention policies
* Audit logs
* Restore testing

---

# 142. Disaster Recovery

The architecture should support recovery from:

* Database failure
* Object-storage failure
* Region failure where applicable
* Application failure
* Infrastructure compromise

Recovery procedures must not weaken E2EE guarantees.

---

# 143. Security Testing

Security testing must occur continuously.

Required categories:

```text
Unit tests
Integration tests
API security tests
E2EE tests
Authorization tests
Mobile security tests
Web security tests
Dependency scanning
Container scanning
Penetration testing
Load testing
Fuzz testing
```

---

# 144. E2EE Test Cases

Test:

* Key generation
* Key exchange
* Session creation
* Encryption
* Decryption
* Tampered ciphertext
* Replay
* Missing messages
* Reordered messages
* Device addition
* Device revocation
* Key rotation
* Offline delivery
* Multi-device delivery

---

# 145. Authorization Test Matrix

Every endpoint should be tested against:

```text
Unauthenticated user
Authenticated user
Wrong user
Wrong device
Disconnected user
Connected partner
Revoked device
Expired token
Admin
Non-admin
```

---

# 146. Mobile Security Testing

Test:

* Locked device
* Unlocked device
* Backgrounding
* Screenshots
* Screen recording
* Rooted device
* Jailbroken device
* App data extraction
* Backup extraction
* Deep links
* Push notifications
* Biometric failures

---

# 147. Web Security Testing

Test:

* XSS
* CSRF
* CSP
* Clickjacking
* Session fixation
* Token theft
* WebSocket authorization
* IndexedDB exposure
* Browser refresh
* Multi-tab sessions
* Malicious extensions

---

# 148. API Penetration Testing

Test:

* IDOR
* Broken authentication
* Broken authorization
* Rate-limit bypass
* Injection
* SSRF
* File upload abuse
* Request smuggling
* HTTP parameter pollution
* Race conditions

---

# 149. Fuzz Testing

Fuzz:

* API payloads
* WebSocket messages
* E2EE envelopes
* Media metadata
* Connection tokens
* URLs
* File headers
* Message IDs

The system must fail safely.

---

# 150. Cryptographic Testing

Cryptographic implementations must use known-good test vectors where available.

Never validate cryptographic correctness solely through:

```text
encrypt()
decrypt()
```

round-trip tests.

Use protocol test vectors and interoperability tests from the selected implementation.

---

# 151. Secure Coding Requirements

Developers must:

* Avoid hardcoded secrets
* Avoid unsafe deserialization
* Validate input
* Use prepared queries
* Avoid dynamic code execution
* Avoid unsafe shell commands
* Use secure random generators
* Avoid custom crypto
* Minimize privileges
* Keep dependencies updated

---

# 152. Secure Randomness

Security-sensitive randomness must use platform cryptographically secure random generators.

Never use:

```text
Math.random()
```

for:

* Tokens
* Keys
* Nonces where protocol requires random generation
* Invitation codes
* Session identifiers

---

# 153. Cryptographic Randomness

The exact cryptographic random-number generation mechanism must be delegated to:

* Operating system CSPRNG
* Mature cryptographic library
* Selected E2EE implementation

---

# 154. Nonce Management

Nonce requirements depend on the selected encryption algorithm.

The implementation must guarantee that nonce requirements are never violated.

Developers must not manually invent nonce schemes without cryptographic review.

---

# 155. Key Rotation

Key rotation should occur according to the selected E2EE protocol and security lifecycle.

Potential triggers:

* Session establishment
* Device addition
* Device removal
* Security event
* Key expiry
* Protocol-defined ratchet step

---

# 156. Cryptographic Versioning

Cryptographic envelopes should include a version.

Example:

```json
{
  "version": 1,
  "protocol": "selected-e2ee-protocol",
  "ciphertext": "...",
  "metadata": {}
}
```

Future protocol upgrades must not silently reinterpret old ciphertext.

---

# 157. Protocol Migration

When cryptographic algorithms or protocols change:

```text
Protocol V1
     |
     v
Compatibility Layer
     |
     v
Protocol V2
```

Migration must be explicitly designed.

Never silently downgrade security.

---

# 158. Downgrade Protection

Clients and servers must prevent attackers from forcing weaker:

* Encryption
* Authentication
* TLS
* Protocol versions

than those supported by policy.

---

# 159. Secure Defaults

Default configuration must enable:

* E2EE
* TLS
* Secure storage
* App lock options
* Private object storage
* Authentication
* Authorization
* Rate limiting
* Logging protections
* Notification privacy

Users should not have to manually enable core security.

---

# 160. Privacy by Default

The default system should minimize:

* Message previews
* Notification content
* Presence exposure
* Metadata
* Tracking
* Analytics
* Device information
* Location information

---

# 161. Security Configuration

Security-sensitive configuration should be centrally managed and version controlled where appropriate.

Examples:

```text
Minimum TLS version
Token expiration
Rate limits
Upload limits
Session lifetime
Password policy
Device limits
```

Secrets themselves must remain outside source control.

---

# 162. Security Headers

The web application should use appropriate security headers, including:

```text
Strict-Transport-Security
Content-Security-Policy
X-Content-Type-Options
Referrer-Policy
Permissions-Policy
```

Additional headers should be applied based on the application's actual browser behavior.

---

# 163. Clickjacking Protection

The web application must prevent unauthorized framing using appropriate CSP and/or browser security headers.

---

# 164. Referrer Privacy

Sensitive URLs must not contain secrets.

Where appropriate, use:

```text
Referrer-Policy: strict-origin-when-cross-origin
```

or a stricter policy based on application requirements.

---

# 165. Third-Party Services

Every third-party service must be evaluated for:

* Data access
* Data retention
* Encryption
* Authentication
* Logging
* Privacy
* Dependency risk

Third-party services should never receive plaintext private communication unless explicitly required and documented.

---

# 166. Push Provider Trust

FCM/APNs/Web Push are treated as delivery infrastructure.

Quepii must not depend on push-provider confidentiality for message contents.

Therefore:

```text
Push Provider
      |
      v
Notification signal
```

not:

```text
Push Provider
      |
      v
Private plaintext message
```

---

# 167. TURN Server Trust

TURN servers should be treated as untrusted relays for media confidentiality.

TURN should relay encrypted traffic rather than decrypting application content.

---

# 168. CDN Trust

If a CDN is used for encrypted media delivery:

```text
Encrypted Object
      |
      v
CDN
      |
      v
Client
```

The CDN must not need access to plaintext.

---

# 169. WAF Trust

A WAF protects infrastructure but does not replace:

* Authentication
* Authorization
* E2EE
* Input validation
* Secure coding

---

# 170. Security vs Availability

Security controls must not create unacceptable availability risks.

For example:

* Certificate pinning
* Aggressive session expiration
* Aggressive device revocation
* Strict rate limits

must be carefully tested before production deployment.

---

# 171. Security vs Usability

Quepii should make secure behavior easy.

Examples:

```text
Automatic E2EE
Automatic key management
Simple device verification
Simple device revocation
Clear security status
Private notification defaults
```

Users should not need cryptographic expertise.

---

# 172. Security UX

Security-sensitive actions must be clear.

Example:

```text
"This device is verified."

"This device was recently added."

"Your partner's security key changed."

"Review device."

"Revoke device."
```

Do not use confusing technical terminology unless additional details are available.

---

# 173. Security Notifications

Important security events should generate user-visible notifications.

Examples:

* New device added
* Device removed
* Security identity changed
* Account authentication from a new device
* Password/passkey changed
* Recovery operation completed

---

# 174. Key Change Handling

If a partner's identity key changes unexpectedly:

The client should:

1. Detect the change
2. Mark the device/session as changed
3. Notify the user
4. Require or recommend verification
5. Avoid silently treating the new identity as trusted

The exact behavior must be defined in `CRYPTOGRAPHY_SPEC.md`.

---

# 175. Security Status

The chat interface may show a simple security indicator:

```text
🔒 End-to-end encrypted
```

Detailed security information may include:

* Device verification
* Identity status
* Key change history
* Security number

---

# 176. Security Model for One-Couple Architecture

Quepii's one-couple architecture simplifies authorization.

For a connected account:

```text
User A
   |
   | exactly one relationship
   |
User B
```

The backend should reject attempts to create:

```text
User A → User C
```

while A remains connected to B.

This invariant must be enforced at database level.

---

# 177. Tenant Isolation

Even though the application is primarily one-to-one, the backend must still treat every account as an isolated security boundary.

Never rely on:

```text
"users normally only have one partner"
```

for authorization.

Every request must independently prove authorization.

---

# 178. Security Boundary Summary

| Boundary                 | Required Protection                |
| ------------------------ | ---------------------------------- |
| Client ↔ Backend         | TLS + authentication               |
| Client A ↔ Client B      | E2EE                               |
| Backend ↔ DB             | TLS + authentication               |
| Backend ↔ Redis          | Private network + authentication   |
| Backend ↔ Object Storage | Private access + encrypted objects |
| Client ↔ Object Storage  | TLS + scoped access                |
| Client ↔ TURN            | Secure WebRTC                      |
| Web ↔ Browser            | HTTPS + CSP + secure session       |
| Device ↔ Local Data      | OS secure storage + encryption     |

---

# 179. Security Levels

Quepii should internally classify data.

## Level 0 — Public

Examples:

* Marketing website content

## Level 1 — Operational

Examples:

* Service health
* Non-sensitive metrics

## Level 2 — Account Sensitive

Examples:

* Email
* Phone
* Device metadata

## Level 3 — Private

Examples:

* Conversation metadata
* Presence
* Relationship information

## Level 4 — Highly Sensitive

Examples:

* Messages
* Media
* Voice notes
* Call content
* Encryption keys

Level 4 data receives the strongest protection.

---

# 180. Data Handling Rules

| Data            | Plaintext Backend |                             Encrypted Backend | Retention      |
| --------------- | ----------------: | --------------------------------------------: | -------------- |
| Messages        |                No |                                           Yes | Policy-defined |
| Media           |                No |                                           Yes | Policy-defined |
| Voice notes     |                No |                                           Yes | Policy-defined |
| Snap content    |                No |                                           Yes | Short-lived    |
| Password        |                No |                                 Password hash | Policy-defined |
| Access token    |                No | Hashed/secure representation where applicable | Short          |
| Private key     |                No |                                No server copy | Device         |
| Device metadata |    Yes, minimized |                                      Optional | Limited        |
| Security logs   |     Metadata only |                         Yes where appropriate | Policy-defined |

---

# 181. Security Requirements for MVP

The MVP must include at minimum:

### Authentication

* Secure authentication
* Session management
* Device registration
* Device revocation

### Connection

* Secure invitation
* Single-use invitation
* One-partner invariant
* Authorization

### Messaging

* E2EE
* Message integrity
* Replay protection
* Secure local storage

### Media

* Client-side encryption
* Private object storage
* Secure media key distribution

### Calls

* Authenticated WebRTC signaling
* DTLS-SRTP
* Secure call authorization

### Mobile

* Keychain/Keystore
* Biometric app lock
* Background privacy

### Web

* HTTPS
* CSP
* Secure authentication
* XSS/CSRF protection where applicable

### Backend

* Authorization
* Rate limiting
* Input validation
* Secure logging
* Secret management

---

# 182. Version 1 Security Requirements

Version 1 should additionally include:

* Multi-device verification
* Device management
* Key-change warnings
* Advanced session management
* Security event history
* Secure account recovery
* Enhanced metadata minimization
* Automated dependency scanning
* Security testing pipeline

---

# 183. Version 2 Security Enhancements

Potential advanced features:

* Key transparency
* Stronger metadata protection
* Advanced abuse prevention
* Privacy-preserving analytics
* Hardware-backed security enhancements
* Reproducible builds
* Enhanced remote device security
* Advanced security audit infrastructure

---

# 184. Security Acceptance Criteria

The product is not considered security-ready unless:

* Messages are E2EE
* Backend cannot directly read messages
* Media is encrypted before upload
* Private keys never leave trusted endpoints
* Unauthorized users cannot access conversations
* Device revocation works
* Connection race conditions are prevented
* Authentication tokens are protected
* Logs contain no plaintext communication
* Push notifications do not expose sensitive message content
* Object storage is private
* Database access is restricted
* APIs enforce authorization
* Rate limits are active
* Security tests pass
* Dependency vulnerabilities are reviewed
* Production secrets are externalized

---

# 185. Security Definition of Done

A feature is security-complete only when:

```text
Feature
  ↓
Threat Model
  ↓
Security Design
  ↓
Implementation
  ↓
Unit Tests
  ↓
Integration Tests
  ↓
Authorization Tests
  ↓
Abuse Tests
  ↓
Logging Review
  ↓
Secrets Review
  ↓
Dependency Review
  ↓
Security Review
  ↓
Production Approval
```

---

# 186. Security Documentation Requirements

The project must maintain:

```text
PRODUCT_SPEC.md
SECURITY_MODEL.md
CRYPTOGRAPHY_SPEC.md
DATABASE_SPEC.md
API_SPEC.md
THREAT_MODEL.md
INCIDENT_RESPONSE.md
PRIVACY_MODEL.md
DEPLOYMENT_SECURITY.md
SECURITY_TEST_PLAN.md
```

---

# 187. Required Separation of Concerns

This document defines **security architecture**.

The following documents must define implementation details:

### `CRYPTOGRAPHY_SPEC.md`

Defines:

* Exact E2EE protocol
* Algorithms
* Key types
* Key lifecycle
* Ratchets
* Prekeys
* Device identity
* Session establishment
* Media-key transport
* Multi-device encryption
* Key verification
* Recovery

### `DATABASE_SPEC.md`

Defines:

* Tables
* Columns
* Constraints
* Indexes
* Encryption fields
* Retention

### `API_SPEC.md`

Defines:

* Endpoints
* Authentication
* Authorization
* Request/response schemas
* Rate limits

### `THREAT_MODEL.md`

Defines:

* Assets
* Attackers
* Attack surfaces
* Threat scenarios
* Mitigations
* Residual risk

---

# 188. Security Anti-Patterns

The following are explicitly prohibited.

## 188.1 Plaintext Message Storage

Never:

```text
database.message = plaintext
```

---

## 188.2 Server-Side Decryption

Never design the backend as:

```text
Client
  ↓ encrypted
Server
  ↓ decrypt
Plaintext
```

---

## 188.3 Hardcoded Secrets

Never:

```javascript
const SECRET = "super-secret";
```

---

## 188.4 Custom Encryption

Never invent:

```text
myEncrypt()
myDecrypt()
```

unless it is merely a wrapper around a reviewed cryptographic implementation and does not define a new cryptographic scheme.

---

## 188.5 Client-Only Authorization

Never assume:

```text
if (user.isAdmin) ...
```

is sufficient.

The server must enforce authorization.

---

## 188.6 Public Object Storage

Never expose private media through public buckets.

---

## 188.7 Sensitive Logs

Never log message plaintext or keys.

---

## 188.8 Long-Lived Tokens

Avoid indefinitely valid access credentials.

---

## 188.9 Plaintext Push Notifications

Never send private messages through push-provider payloads.

**Implementation (Modules 16–20):** `notifyUserDevices` emits only type + opaque ids + generic/hidden labels into Redis `push:outbox`. Social link previews are local-only (no server URL fetch). Presence/typing are couple-scoped and ephemeral. Call media is WebRTC client-side; TURN secrets stay server-side. App lock is a local UI gate and does not substitute for device revocation. See `docs/MODULES_16_20.md`.

**Implementation (Modules 21–25):** Web CSP/HSTS/open-redirect hardening; mobile SecureStore + cleartext deny + deep-link allowlist; ciphertext-only offline outbox; server-enforced blocking/reporting; Redis-backed realtime fan-out with event IDs and WS rate limits. See `docs/MODULES_21_25.md`.

---

# 189. Residual Risks

Even after implementing this security model, risks remain.

Examples:

* Compromised user device
* Malware
* Root/jailbreak compromise
* Browser compromise
* Malicious browser extensions
* Screen recording
* Physical observation
* Recipient copying content
* Metadata leakage
* Traffic analysis
* Availability attacks
* Push provider compromise
* Infrastructure compromise
* Social engineering
* Account recovery compromise

Security documentation must explicitly communicate these limitations.

---

# 190. Security Guarantees

Quepii may reasonably claim:

> Quepii is designed so that private communication is encrypted end-to-end and backend infrastructure stores and transports encrypted communication data rather than requiring access to plaintext communication content.

Quepii should **not** claim:

> "Nobody can ever access your data."

or:

> "Your data is impossible to hack."

or:

> "Screenshots are impossible."

or:

> "The server can never be compromised."

Security claims must remain technically defensible.

---

# 191. Final Security Architecture

The intended security architecture is:

```text
                    USER A
                      |
                      v
              ┌───────────────┐
              │ Quepii Client │
              │               │
              │ E2EE          │
              │ Identity Key  │
              │ Session Keys  │
              │ Secure Store  │
              └───────┬───────┘
                      |
                  TLS / WSS
                      |
                      v
        ┌─────────────────────────────┐
        │       QUEPII BACKEND       │
        │                             │
        │ Authentication             │
        │ Authorization              │
        │ Connection Manager         │
        │ Message Router              │
        │ Realtime                    │
        │ Call Signaling              │
        │ Push Notifications          │
        │ Rate Limiting               │
        └──────┬───────────┬──────────┘
               |           |
               v           v
        ┌────────────┐  ┌───────────────┐
        │ PostgreSQL │  │ Object Storage│
        │            │  │               │
        │ Metadata   │  │ Ciphertext    │
        │ Ciphertext │  │ Media         │
        └────────────┘  └───────────────┘
               |
               |
          No plaintext
               |
               v
              TLS
               |
               v
       ┌────────────────┐
       │ Quepii Client B│
       │                │
       │ E2EE           │
       │ Identity Key   │
       │ Session Keys   │
       │ Secure Store   │
       └────────────────┘
               |
               v
             USER B
```

---

# 192. Core Security Principle

The most important architectural rule in Quepii is:

```text
                    TRUSTED
                       │
        ┌──────────────┴──────────────┐
        │                             │
   User Device A                User Device B
        │                             │
        └────────── E2EE ─────────────┘
                       │
                       │
                 UNTRUSTED FOR
                 PLAINTEXT CONTENT
                       │
                       v
               Quepii Backend
```

The server exists to:

```text
Authenticate
Authorize
Route
Store ciphertext
Deliver
Synchronize
Signal
Rate-limit
Monitor infrastructure
```

The server does **not** exist to:

```text
Read messages
Decrypt media
Read voice notes
Decrypt calls
Access private keys
Inspect conversation plaintext
```

---

# 193. Final Security Rule

> **Encrypt at the trusted endpoint, transmit ciphertext, store ciphertext, and decrypt only at an authorized endpoint.**

Every future Quepii feature must be reviewed against this rule.

If a proposed feature requires the backend to receive plaintext communication content, it must undergo an explicit security review and document why the exception is necessary.

No feature should silently weaken the E2EE trust model.

---

# 194. Security Review Checklist

Before approving any new Quepii feature, answer:

### Data

* What data does the feature process?
* Is the data sensitive?
* Does the server receive plaintext?
* Can the data be minimized?

### Authentication

* Who is allowed to use the feature?
* How is the user authenticated?
* How is the device authenticated?

### Authorization

* Can another user access the resource?
* Is authorization enforced server-side?
* Are object IDs protected against IDOR?

### Encryption

* Is data encrypted in transit?
* Is sensitive content E2EE?
* Where are keys stored?
* Can the backend decrypt the data?

### Storage

* Is the data stored?
* Where?
* For how long?
* Is it encrypted?

### Logging

* Could plaintext enter logs?
* Could tokens enter logs?
* Could keys enter logs?

### Abuse

* Can the feature be spammed?
* Can it be brute-forced?
* Can it become a DoS vector?

### Privacy

* Does it expose metadata?
* Is the metadata necessary?
* Can retention be reduced?

### Recovery

* What happens if a device is compromised?
* Can the device be revoked?
* Can keys be rotated?

### Failure

* What happens if encryption fails?
* What happens if authorization fails?
* Does the system fail closed?

---

# 195. Final Security Statement

Quepii is designed as a privacy-first, end-to-end encrypted communication system where the strongest trust is placed in the authorized user endpoints rather than backend infrastructure.

The backend should be assumed to be a potentially compromised transport and storage layer.

The architecture therefore follows:

```text
                    SECURITY MODEL

             ┌───────────────────────┐
             │     USER DEVICE       │
             │                       │
             │ Identity              │
             │ Private Keys          │
             │ E2EE                  │
             │ Plaintext             │
             └───────────┬───────────┘
                         │
                    ENCRYPT
                         │
                         v
             ┌───────────────────────┐
             │       INTERNET        │
             │                       │
             │ TLS + Ciphertext      │
             └───────────┬───────────┘
                         │
                         v
             ┌───────────────────────┐
             │    QUEPII BACKEND     │
             │                       │
             │ Auth                  │
             │ Authorization         │
             │ Routing               │
             │ Ciphertext Storage    │
             │ Realtime              │
             └───────────┬───────────┘
                         │
                         │ ciphertext
                         v
             ┌───────────────────────┐
             │     USER DEVICE       │
             │                       │
             │ E2EE                  │
             │ Private Keys          │
             │ Decryption            │
             │ Plaintext             │
             └───────────────────────┘
```

**Core rule:**

> **The Quepii server must not need to know what two connected users are saying to each other.**

That principle should guide the database, API, backend, mobile, web, media, calling, notification, infrastructure, and future feature designs.
