# Quepii — Product Specification

**Document:** `PRODUCT_SPEC.md`
**Product:** Quepii
**Document Version:** 1.0
**Status:** Product Definition
**Platforms:** Android, iOS, Web
**Primary Model:** Private 1-to-1 couples communication
**Security Model:** End-to-End Encrypted (E2EE)
**Architecture Model:** Client-first encryption, server-assisted synchronization and communication

---

# 1. Product Overview

## 1.1 Product Name

**Quepii**

Quepii is a private communication platform designed specifically for two connected people, primarily couples.

The core concept is that a Quepii account can have **at most one active partner connection**.

Once two users are connected:

```text
                    QUEPII
                      │
             ┌────────┴────────┐
             │                 │
           USER A            USER B
             │                 │
             └──── PRIVATE ────┘
                    CONNECTION
```

Neither user can establish another partner connection while the existing connection remains active.

---

# 2. Product Vision

Quepii should provide a private digital space where two connected users can communicate without the communication platform itself having access to the plaintext content.

The product combines:

* Private messaging
* Voice notes
* Audio calls
* Video calls
* Photos
* Videos
* Documents
* Stickers
* Reactions
* Disappearing snaps
* Social-media sharing
* Shared memories
* Biometric app protection
* Privacy Shield
* Multi-device synchronization

The product should prioritize:

1. Privacy
2. Security
3. Simplicity
4. Reliability
5. Fast communication
6. Couple-oriented experiences
7. Cross-platform consistency

---

# 3. Product Principles

## 3.1 Privacy by design

Privacy must be part of the architecture rather than an optional feature.

Sensitive communication should be encrypted on the user's device before transmission.

---

## 3.2 Server should not require plaintext

The backend should primarily provide:

* Authentication
* User/account management
* Connection management
* Message routing
* Synchronization
* Encrypted media storage
* Push notification coordination
* WebRTC signaling
* Device management

The backend should not require access to:

* Message plaintext
* Voice-note plaintext
* Media plaintext
* Call audio
* Call video
* Private encryption keys

---

## 3.3 One partner per account

The fundamental product invariant is:

```text
User → 0 or 1 active connection
```

Never:

```text
User A → User B
User A → User C
```

unless the original connection has been explicitly terminated according to the product's connection rules.

This restriction must be enforced server-side and at the database level.

---

## 3.4 Client-side cryptography

Encryption and decryption of private content should happen on the user's trusted device whenever possible.

---

## 3.5 No custom cryptographic protocol

Quepii must use established, reviewed cryptographic primitives and a mature secure messaging protocol/library.

Quepii must not implement a custom encryption protocol merely by combining generic AES/RSA functions.

---

# 4. Target Platforms

## 4.1 Android

Primary application capabilities:

* Messaging
* Media
* Voice notes
* Audio calls
* Video calls
* Push notifications
* Biometrics
* Secure local storage
* Privacy Shield
* Device management

---

## 4.2 iOS

Primary application capabilities:

* Messaging
* Media
* Voice notes
* Audio calls
* Video calls
* Push notifications
* Face ID
* Touch ID where supported
* Secure local storage
* Privacy Shield
* Device management

---

## 4.3 Web

The web application should provide:

* Messaging
* Media
* Voice notes
* Stickers
* Snaps
* Social media sharing
* Audio/video calls where supported
* Web push
* WebAuthn/passkeys
* Multi-device support

The web application must follow browser security constraints and must not assume native mobile capabilities.

---

# 5. User Types

## 5.1 Unconnected User

A registered user without a partner connection.

Capabilities:

* Manage profile
* Generate connection invitation
* Accept connection invitation
* Configure account/security settings

Cannot:

* Message another arbitrary user
* Search for arbitrary users for communication
* Create multiple active partner connections

---

## 5.2 Connected User

A user with one active partner.

Capabilities:

* Message partner
* Send media
* Send voice notes
* Send snaps
* Send stickers
* Share social links
* Audio call partner
* Video call partner
* View shared content
* Manage connected devices

Cannot:

* Establish another partner connection while the current connection is active

---

# 6. Account Model

Each account contains:

```text
User
├── Account Identity
├── Profile
├── Authentication Credentials
├── Devices
├── Cryptographic Identity
├── Connection
└── Preferences
```

---

# 7. Authentication

Quepii should support secure authentication mechanisms.

Potential methods:

* Email authentication
* Phone authentication
* Passkeys
* Device authentication
* Recovery mechanism

Authentication credentials must be separate from messaging encryption keys.

---

# 8. Device Model

Each account can have multiple trusted devices.

Example:

```text
User A
├── Android Device
├── iPhone
└── Web Browser
```

Each device must have an independent cryptographic identity.

Device records should include:

* Device ID
* User ID
* Platform
* Device name
* Public identity information
* Push token
* Created timestamp
* Last active timestamp
* Revocation status

Private cryptographic keys must never be uploaded to the backend.

---

# 9. Couple Connection System

## 9.1 Connection concept

A user creates an invitation.

The invitation can be represented as:

* Link
* QR code
* Short-lived invitation code

Example:

```text
https://quepii.com/connect/<random-token>
```

The token must:

* Be cryptographically random
* Be short-lived
* Be single-use
* Not contain sensitive user information
* Be invalidated after use
* Be invalidated when explicitly cancelled

---

# 10. Connection Flow

```text
User A
  │
  ├── Generate invitation
  │
  ▼
Invitation Token
  │
  ▼
Share Link / QR
  │
  ▼
User B
  │
  ├── Open invitation
  │
  ▼
Authentication
  │
  ▼
Server validates invitation
  │
  ├── Check A connection state
  ├── Check B connection state
  └── Validate token
  │
  ▼
Atomic connection transaction
  │
  ▼
A ↔ B Connected
```

---

# 11. Connection Rules

The backend must enforce:

```text
User A active_connection_count <= 1
User B active_connection_count <= 1
```

A connection request must fail if either user already has an active connection.

The database must have appropriate unique constraints to prevent race conditions.

Example race:

```text
A accepts B
A accepts C
```

Both requests must not be able to succeed simultaneously.

---

# 12. Connection States

Supported states:

```text
PENDING
ACTIVE
REJECTED
CANCELLED
DISCONNECTED
EXPIRED
BLOCKED
```

---

# 13. Disconnecting

The product must define a clear disconnect policy.

When a connection is terminated:

* Existing communication history remains encrypted.
* Local data handling follows user settings.
* Future messages are disabled.
* Existing sessions can be revoked.
* Devices may need re-verification before a new connection.
* A new connection can only be established according to the configured reconnect policy.

---

# 14. Messaging

Quepii messaging is strictly one-to-one.

Supported message types:

```text
TEXT
IMAGE
VIDEO
AUDIO
VOICE_NOTE
DOCUMENT
STICKER
GIF
SNAP
REACTION
SHARED_LINK
SYSTEM
CALL_EVENT
```

---

# 15. Text Message Requirements

Text messages must support:

* Send
* Receive
* Delivery state
* Read state
* Reply
* Reaction
* Edit
* Delete
* Copy
* Forward where allowed
* Retry
* Offline queue
* Synchronization

---

# 16. Message States

```text
COMPOSING
QUEUED
SENDING
SENT
DELIVERED
READ
FAILED
EXPIRED
DELETED
```

---

# 17. Message Encryption

The client must encrypt the message before transmission.

Conceptual flow:

```text
Plaintext
   │
   ▼
E2EE session
   │
   ▼
Ciphertext
   │
   ▼
Server
   │
   ▼
Recipient
   │
   ▼
E2EE session
   │
   ▼
Plaintext
```

The server must not need the plaintext message to route it.

---

# 18. Message Envelope

The message protocol should support an envelope similar to:

```json
{
  "protocolVersion": 1,
  "messageId": "uuid",
  "conversationId": "uuid",
  "senderDeviceId": "uuid",
  "recipientDeviceId": "uuid",
  "messageType": "TEXT",
  "ciphertext": "...",
  "createdAt": "timestamp"
}
```

The exact cryptographic fields must be defined in `CRYPTOGRAPHY_SPEC.md`.

---

# 19. Voice Notes

Quepii must support encrypted voice notes.

Features:

* Record
* Pause
* Resume
* Cancel
* Send
* Playback
* Playback speed
* Waveform
* Duration
* Download where permitted
* Delete

Supported playback:

```text
0.5x
1x
1.5x
2x
```

---

# 20. Voice Note Architecture

```text
Microphone
    │
    ▼
Record
    │
    ▼
Encode/compress
    │
    ▼
Generate waveform
    │
    ▼
Encrypt locally
    │
    ▼
Encrypted upload
    │
    ▼
Recipient
    │
    ▼
Decrypt locally
    │
    ▼
Playback
```

Voice-note encryption follows the same security principles as media encryption.

---

# 21. Media Upload

Supported media:

* Images
* Videos
* Audio
* Voice notes
* Documents
* GIFs
* Stickers

Media must be encrypted before upload.

---

# 22. Media Encryption

Conceptual flow:

```text
Original File
    │
    ▼
Generate random media key
    │
    ▼
Encrypt file locally
    │
    ▼
Upload encrypted blob
    │
    ▼
Store object
    │
    ▼
Send encrypted media metadata
```

The server must not receive the plaintext media encryption key.

---

# 23. Media Metadata

Potential metadata:

```text
mediaId
messageId
mimeType
size
duration
width
height
hash
createdAt
expiration
```

Sensitive metadata should be minimized.

---

# 24. Media Storage

Encrypted media should be stored in private object storage.

Example:

```text
Object Storage
└── encrypted/
    ├── random-object-id-1
    ├── random-object-id-2
    └── random-object-id-3
```

Objects must not be publicly accessible.

---

# 25. Image Features

Images should support:

* Camera
* Gallery
* Multiple selection
* Compression
* Preview
* Crop
* Rotate
* Basic annotation
* Caption
* Send as snap
* Send as normal message

---

# 26. Video Features

Videos should support:

* Camera recording
* Gallery selection
* Compression
* Preview
* Duration display
* Caption
* Snap mode
* Normal message mode

---

# 27. Stickers

Sticker system:

```text
Sticker Packs
├── Default
├── Favorites
├── Recently Used
└── Custom
```

Features:

* Send sticker
* Favorite sticker
* Add sticker pack
* Custom sticker
* Animated sticker where supported

---

# 28. Reactions

Messages may receive reactions.

Initial reactions:

```text
❤️
😂
😍
😢
😮
👍
👎
```

Reaction data should be represented as encrypted message content where appropriate.

---

# 29. Snaps

Snaps are temporary media messages.

Supported types:

* Photo snap
* Video snap

Properties:

```text
expiration
view count
opened state
created timestamp
```

---

# 30. Snap Modes

Initial modes:

```text
VIEW_ONCE
TIMED
NORMAL
```

Timed options may include:

```text
3 seconds
5 seconds
10 seconds
```

The exact values should remain configurable.

---

# 31. Snap Lifecycle

```text
CREATED
   ↓
ENCRYPTED
   ↓
SENT
   ↓
DELIVERED
   ↓
OPENED
   ↓
VIEWED
   ↓
EXPIRED
```

The server should delete expired encrypted objects according to retention policy.

Quepii must not claim that it can prevent a recipient from making an external copy of displayed content.

---

# 32. Social Media Sharing

Quepii should support sharing content from:

* Instagram
* Threads
* X
* YouTube
* Other supported URL providers

Users can paste a URL or use the operating system share sheet.

---

# 33. Social Media Link Card

A shared link can appear as:

```text
┌─────────────────────────────┐
│ Instagram                   │
│                             │
│        PREVIEW              │
│                             │
│ @creator                    │
│ Caption / title             │
│                             │
│ Open original →             │
└─────────────────────────────┘
```

Quepii should use official APIs, metadata, or embed mechanisms where available.

It must not depend on unauthorized scraping as a core product feature.

---

# 34. Shared Media Composer

All media should be accessible from a unified composer.

```text
+
├── Camera
├── Gallery
├── Video
├── Voice
├── Document
├── Sticker
├── Snap
└── Share Link
```

---

# 35. Audio Calls

Audio calls use WebRTC.

Call lifecycle:

```text
IDLE
 ↓
OUTGOING
 ↓
RINGING
 ↓
CONNECTING
 ↓
CONNECTED
 ↓
ENDED
```

Support:

* Mute
* Speaker
* Bluetooth
* Call timer
* Network recovery
* Call termination
* Missed call

---

# 36. Video Calls

Video calls use WebRTC.

Support:

* Camera on/off
* Camera switch
* Microphone mute
* Speaker
* Bluetooth
* Picture-in-picture where supported
* Network adaptation
* Reconnection

---

# 37. Call Signaling

The backend is responsible for signaling.

The backend should exchange:

* Session descriptions
* ICE candidates
* Call state

The backend must not be designed to receive normal call media as plaintext.

---

# 38. STUN/TURN

Quepii should provide:

* STUN
* TURN

TURN credentials should be short-lived and authenticated.

TURN servers should relay encrypted traffic rather than becoming trusted media decryption endpoints.

---

# 39. Presence

Presence states:

```text
ONLINE
OFFLINE
AWAY
CALLING
```

Typing states:

```text
TYPING
RECORDING_VOICE
```

Presence information should be minimized and configurable.

---

# 40. Offline Messaging

The system must support:

```text
User A online
User B offline
```

Messages are stored server-side in encrypted form until the recipient synchronizes.

Synchronization must support:

* Retry
* Deduplication
* Ordering
* Acknowledgement
* Cursor-based sync
* Conflict handling

---

# 41. Push Notifications

Android:

```text
Firebase Cloud Messaging
```

iOS:

```text
Apple Push Notification service
```

Web:

```text
Web Push
```

Push notifications must not contain sensitive plaintext message content.

Preferred payload:

```json
{
  "type": "NEW_MESSAGE",
  "conversationId": "..."
}
```

User-facing notification:

```text
❤️ New message
```

---

# 42. Call Notifications

Incoming calls should generate platform-appropriate call notifications.

The implementation should use native call experiences where supported.

---

# 43. Biometric App Lock

Quepii must support:

* Fingerprint
* Face authentication
* Device biometric authentication

The biometric should authorize access to protected local secrets rather than become the encryption key itself.

---

# 44. Android Security

Android should use:

* Android Keystore
* BiometricPrompt
* Secure storage
* Protected local database
* Screenshot/privacy controls where appropriate

---

# 45. iOS Security

iOS should use:

* Keychain
* LocalAuthentication
* Secure Enclave where applicable
* Protected local storage
* Screen/app lifecycle privacy mechanisms

---

# 46. Web Security

Web should support:

* WebAuthn
* Passkeys
* WebCrypto
* IndexedDB
* HTTPS
* Secure cookies
* CSP
* HSTS
* Strict dependency management

Sensitive cryptographic material must not casually be placed in localStorage.

---

# 47. Privacy Shield

Privacy Shield protects the application when it is not actively being viewed by the authenticated owner.

Features:

```text
App background protection
App switcher blur
Notification privacy
Instant lock
Biometric unlock
Screen recording handling where supported
Screenshot handling where supported
```

---

# 48. Privacy Screen

When the app becomes inactive:

```text
Quepii
   ↓
Privacy Screen
   ↓
Biometric
   ↓
Unlock
```

Example:

```text
┌────────────────────────────┐
│                            │
│          🔒 Quepii         │
│                            │
│      Authentication        │
│                            │
└────────────────────────────┘
```

The privacy screen should not expose message content.

---

# 49. Face-Down Privacy Trigger

The product may support an optional motion-based privacy trigger on platforms where appropriate APIs permit it.

However, this is not a core security guarantee.

The primary security mechanism remains:

```text
Background
+
Privacy Shield
+
Biometric authentication
+
Protected cryptographic keys
```

The application must not depend on unrestricted background sensor behavior, particularly on iOS.

---

# 50. App Lock Settings

Users can configure:

```text
Immediately
30 seconds
1 minute
5 minutes
15 minutes
Manual
```

Authentication options:

```text
Biometric
Device authentication
PIN fallback
```

---

# 51. Notification Privacy

Options:

```text
Show notification
Show "New message"
Show sender
Show content
```

Recommended default:

```text
New message
```

rather than message plaintext.

---

# 52. Screenshot Privacy

Where the platform permits:

* Protect sensitive screens
* Detect or restrict screenshots where supported
* Blur app previews
* Protect snap screens where possible

Quepii must not claim that it can completely prevent external recording.

---

# 53. Local Data Protection

Local application data should be protected.

Sensitive local data includes:

* Messages
* Media metadata
* Session state
* Cryptographic keys
* Device identity

Private keys must use platform-provided secure storage mechanisms where possible.

---

# 54. Multi-Device

Example:

```text
User A
├── Android
├── iPhone
└── Web

User B
├── Android
└── Web
```

All trusted devices participate in the user's cryptographic identity architecture.

Removing a device must revoke its ability to participate in future secure communication.

---

# 55. Device Verification

Users should be able to verify their partner's devices.

Possible mechanisms:

* QR verification
* Security code
* Key fingerprint

Security changes should generate a visible warning.

Example:

```text
⚠ Security information changed

A device associated with your partner
has changed.

Verify the connection again.
```

---

# 56. Account Security

Features:

* Session management
* Device list
* Device revocation
* Login history
* Security notifications
* Passkeys
* Recovery flow
* Rate limiting

---

# 57. Blocking

Although Quepii is a two-person platform, blocking should still exist.

Blocking should:

* Stop messages
* Stop calls
* Stop invitations
* Stop notifications
* Prevent communication

The exact behavior of existing data must follow the privacy policy and user settings.

---

# 58. Reporting

Because Quepii is E2EE, server-side automated inspection of normal conversations should not be assumed.

User-initiated reporting should allow:

```text
Select message
      ↓
Report
      ↓
User explicitly submits selected content
      ↓
Moderation review
```

Only content explicitly submitted for reporting should leave the normal private communication context for moderation purposes.

---

# 59. Data Minimization

The backend should retain the minimum metadata required for operation.

Avoid unnecessary retention of:

* Message plaintext
* Media plaintext
* Location
* Contacts
* Call content
* Private keys
* Unnecessary browsing information

---

# 60. Account Deletion

User must be able to request account deletion.

Deletion should cover:

* Account
* Sessions
* Device associations
* Connection
* Server-side encrypted message data according to retention policy
* Encrypted media objects
* Push tokens
* Non-required metadata

Legal/security audit records may have separate retention requirements.

---

# 61. Database

Core entities:

```text
users
devices
connections
connection_invitations

identity_keys
prekeys
device_keys

messages
message_receipts

media_objects
stickers
sticker_packs
snaps

calls
call_participants

push_tokens
sessions

security_events
audit_events
```

---

# 62. Database Security

Database must:

* Be private
* Require authenticated access
* Use encryption at rest
* Use TLS
* Use least-privilege accounts
* Have backups
* Have backup encryption
* Have access auditing

---

# 63. Redis

Redis should handle temporary state such as:

* Presence
* Typing
* WebSocket sessions
* Rate limits
* Call state
* Temporary locks
* Temporary invitation state

Redis must not become the authoritative permanent message database.

---

# 64. Object Storage

Encrypted media objects should be stored privately.

Example:

```text
encrypted-media/
    <random-object-id>
```

Access should require authenticated authorization.

Signed URLs, if used, must be short-lived.

---

# 65. Backend Architecture

Initial architecture should use a modular backend.

```text
API
├── Auth
├── Users
├── Devices
├── Connections
├── Messages
├── Media
├── Snaps
├── Stickers
├── Calls
├── Notifications
├── Presence
├── Sync
└── Security
```

Avoid unnecessary microservices in the initial product.

---

# 66. Realtime Architecture

WebSocket channels should handle:

* Message events
* Delivery events
* Read events
* Typing
* Presence
* Call signaling
* Device synchronization

Every realtime event must be authenticated and authorized.

---

# 67. API Security

Every API must implement:

* Authentication
* Authorization
* Input validation
* Rate limiting
* Request size limits
* Secure headers
* CORS policy
* CSRF protection where applicable
* Audit logging
* Error handling

---

# 68. File Upload Security

Even though media is encrypted, uploads still require protection against abuse.

Implement:

* File size limits
* Request rate limits
* MIME validation
* Resource quotas
* Storage quotas
* Malformed input handling
* Upload expiration
* Abuse prevention

Encrypted files should not automatically be assumed to be safe merely because they are encrypted.

---

# 69. Observability

Monitor:

* API latency
* WebSocket connections
* Message delivery latency
* Push delivery
* Call connection success
* TURN usage
* Storage usage
* Database health
* Redis health
* Crash rates

Do not log plaintext private content.

---

# 70. Analytics

Product analytics must be privacy-conscious.

Acceptable examples:

```text
app_opened
message_sent
call_started
call_ended
media_uploaded
```

Avoid collecting:

```text
message_text
voice_content
photo_content
video_content
private conversations
```

---

# 71. Security Logging

Security logs may include:

```text
login
logout
device_added
device_removed
connection_created
connection_removed
authentication_failure
suspicious_request
rate_limit_triggered
```

Logs must not include private message content or cryptographic secrets.

---

# 72. Performance Requirements

Target:

### Messaging

Normal message delivery should feel near-real-time under normal network conditions.

### Media

Uploads should support resumable/retry behavior.

### Calls

Calls should adapt to network conditions.

### Application

UI must remain responsive while encryption, compression and uploads happen in background workers where appropriate.

---

# 73. Reliability

The system should tolerate:

* Temporary network loss
* Server restart
* WebSocket disconnect
* Mobile backgrounding
* App restart
* Device reboot
* Push delivery delay
* TURN failure
* Database failover

---

# 74. Offline-first behavior

The client should maintain an encrypted local queue:

```text
Message
 ↓
Encrypt
 ↓
Local encrypted queue
 ↓
Network available?
 ├── YES → Send
 └── NO → Wait
```

When connectivity returns:

```text
Queue
 ↓
Retry
 ↓
Server acknowledgement
 ↓
Mark sent
```

---

# 75. Security Threats

Quepii must explicitly consider:

```text
Network interception
Database compromise
Object-storage compromise
API abuse
Credential theft
Device theft
Session theft
Replay attacks
MITM
XSS
CSRF
Supply-chain attacks
Malicious dependencies
WebSocket abuse
TURN abuse
Push notification leakage
Local storage compromise
```

---

# 76. Security Objective

The target security property is:

> An attacker who intercepts network traffic or obtains server-side encrypted message/media data should not be able to recover communication plaintext without compromising a trusted endpoint or obtaining the relevant cryptographic keys.

This does not imply protection against:

* Malware on the user's device
* A compromised operating system
* A malicious browser environment
* Someone physically observing the screen
* Someone photographing the screen
* A user intentionally sharing content

---

# 77. E2EE Security Requirements

The cryptographic design should provide, as applicable:

* Authentication
* Forward secrecy
* Key rotation
* Replay protection
* Message integrity
* Device verification
* Device revocation
* Multi-device support
* Session recovery
* Secure key storage

The exact cryptographic construction must be specified separately in:

```text
CRYPTOGRAPHY_SPEC.md
```

---

# 78. No Custom Cryptography

The project must not:

* Invent a new encryption protocol
* Store private keys server-side
* Use passwords directly as encryption keys
* Reuse nonces improperly
* Implement cryptographic primitives manually
* Send plaintext through logs
* Put private keys in API responses

---

# 79. Testing Strategy

## Unit tests

Test:

* Authentication
* Connection rules
* Message state
* Permissions
* Expiration
* Device management

## Integration tests

Test:

```text
A → B text
A → B image
A → B video
A → B voice
A → B snap
A → B sticker
A → B call
```

## Cryptographic tests

Test:

* Key generation
* Session establishment
* Encryption
* Decryption
* Replay
* Duplicate messages
* Out-of-order messages
* Key rotation
* Device revocation

---

# 80. Security Testing

Before production:

```text
Static analysis
Dependency scanning
Secret scanning
API penetration testing
Web penetration testing
Mobile penetration testing
Infrastructure testing
WebRTC testing
Cryptographic review
```

A specialized independent security review should be completed before making strong public security claims.

---

# 81. CI/CD

Every pull request should run:

```text
Lint
 ↓
Typecheck
 ↓
Unit tests
 ↓
Integration tests
 ↓
Security scans
 ↓
Build
```

Production:

```text
Build
 ↓
Staging
 ↓
E2E
 ↓
Approval
 ↓
Production
```

---

# 82. Environments

Maintain:

```text
development
staging
production
```

Each environment must have separate:

* Database
* Redis
* Object storage
* Secrets
* Push credentials
* TURN credentials

---

# 83. Backup and Recovery

Implement:

* Automated database backups
* Encrypted backups
* Backup retention
* Restore testing
* Disaster recovery plan

Backups containing encrypted application data must be protected as sensitive infrastructure.

---

# 84. Initial MVP

The first production-oriented MVP should contain:

```text
✓ Authentication
✓ User profile
✓ One-partner connection
✓ Device registration
✓ E2EE text
✓ Images
✓ Videos
✓ Voice notes
✓ Stickers
✓ Delivery/read status
✓ Push notifications
✓ Basic audio calls
✓ Basic video calls
✓ Biometric app lock
✓ Privacy Shield
✓ Basic web application
```

---

# 85. Version 1

Add:

```text
✓ Snaps
✓ Disappearing messages
✓ Social-media link sharing
✓ Multi-device
✓ Device verification
✓ WebAuthn
✓ Advanced WebRTC
✓ Advanced privacy controls
✓ Custom stickers
✓ Improved offline synchronization
```

---

# 86. Version 2

Potential future features:

```text
Shared memories
Couple timeline
Shared albums
Shared notes
Shared calendar
Private reactions
Custom themes
Advanced snap experiences
Additional media integrations
```

These features should not delay the secure core.

---

# 87. Out of Scope for Initial MVP

Do not initially build:

```text
Public social network
Group chats
Public profiles
Open user discovery
Large communities
Public feeds
Advertising
Server-side message analysis
AI analysis of private conversations
```

The product's differentiator is its private 1-to-1 model.

---

# 88. Initial Application Navigation

## Mobile

```text
Splash
 ↓
Authentication
 ↓
Biometric / App Lock
 ↓
Connection State
```

If connected:

```text
Home
├── Chat
├── Snaps
├── Media
├── Calls
└── Settings
```

If not connected:

```text
Connect with Partner
├── Generate Link
├── Show QR
└── Enter Invitation
```

---

# 89. Chat Screen

```text
┌──────────────────────────────┐
│ ← Partner             📞 📹  │
├──────────────────────────────┤
│                              │
│        ❤️ Message            │
│                              │
│  Message               10:32 │
│                              │
│       🎙️ Voice note          │
│                              │
├──────────────────────────────┤
│ + │ Type message... │ 🎙️ │➤ │
└──────────────────────────────┘
```

---

# 90. Media Composer

```text
┌──────────────────────────────┐
│ Camera                       │
│ Gallery                      │
│ Video                        │
│ Voice                        │
│ Document                     │
│ Sticker                      │
│ Snap                         │
│ Share Link                   │
└──────────────────────────────┘
```

---

# 91. Privacy Settings

```text
Privacy
├── App Lock
├── Biometric
├── Privacy Shield
├── Notification Privacy
├── Screen Privacy
├── Linked Devices
└── Security Verification
```

---

# 92. Account Settings

```text
Account
├── Profile
├── Authentication
├── Devices
├── Connection
├── Notifications
├── Privacy
├── Storage
├── Data
└── Delete Account
```

---

# 93. Security Settings

```text
Security
├── App Lock
├── Biometric
├── Devices
├── Security Verification
├── Active Sessions
├── Login History
└── Security Notifications
```

---

# 94. Product Success Criteria

Quepii MVP is successful when:

```text
1. Two users can securely establish one connection.

2. A user cannot create a second active partner connection.

3. Text messages are encrypted before leaving the client.

4. Server-side storage does not contain message plaintext.

5. Media is encrypted before upload.

6. Voice notes are encrypted before upload.

7. Audio/video calls work through WebRTC.

8. Push notifications do not expose private content.

9. Mobile application can be protected with platform biometrics.

10. Privacy Shield protects application content when the app becomes inactive.

11. Web supports the intended secure communication model.

12. Devices can be added and revoked securely.

13. Offline synchronization works correctly.

14. Independent security testing identifies no critical unresolved issue.
```

---

# 95. Product Development Sequence

The implementation sequence is:

```text
PRODUCT SPECIFICATION
        ↓
THREAT MODEL
        ↓
CRYPTOGRAPHY SPECIFICATION
        ↓
DATABASE SPECIFICATION
        ↓
API SPECIFICATION
        ↓
REPOSITORY FOUNDATION
        ↓
AUTHENTICATION
        ↓
DEVICE IDENTITY
        ↓
COUPLE CONNECTION
        ↓
E2EE PROTOCOL
        ↓
TEXT MESSAGING
        ↓
MEDIA
        ↓
VOICE NOTES
        ↓
STICKERS
        ↓
SNAPS
        ↓
NOTIFICATIONS
        ↓
WEBRTC
        ↓
BIOMETRICS
        ↓
PRIVACY SHIELD
        ↓
WEB
        ↓
MULTI-DEVICE
        ↓
SECURITY TESTING
        ↓
INDEPENDENT SECURITY REVIEW
        ↓
BETA
        ↓
PRODUCTION
```

---

# 96. Definition of Done

A module is not considered complete until:

```text
[ ] Functional implementation complete
[ ] Unit tests complete
[ ] Integration tests complete
[ ] Error handling implemented
[ ] Authorization verified
[ ] Logging reviewed
[ ] Sensitive information excluded from logs
[ ] Performance checked
[ ] Security implications reviewed
[ ] Documentation updated
[ ] API documented
[ ] Mobile/web behavior tested
```

For cryptographic modules:

```text
[ ] Protocol design reviewed
[ ] Implementation reviewed
[ ] Test vectors included
[ ] Failure behavior tested
[ ] Key lifecycle tested
[ ] Device revocation tested
[ ] Replay protection tested
[ ] Independent review completed
```

---

# 97. Required Project Documentation

The repository must eventually contain:

```text
docs/
├── PRODUCT_SPEC.md
├── ARCHITECTURE.md
├── THREAT_MODEL.md
├── CRYPTOGRAPHY_SPEC.md
├── DATABASE_SPEC.md
├── API_SPEC.md
├── WEBSOCKET_SPEC.md
├── WEBRTC_SPEC.md
├── DEVICE_SECURITY.md
├── PRIVACY_MODEL.md
├── MEDIA_SECURITY.md
├── NOTIFICATION_SPEC.md
├── OFFLINE_SYNC_SPEC.md
├── DEPLOYMENT.md
├── MONITORING.md
├── DISASTER_RECOVERY.md
├── SECURITY_CHECKLIST.md
└── RELEASE_CHECKLIST.md
```

---

# 98. Product Identity

**Product name:** Quepii

**Category:** Private couples communication

**Primary differentiator:**

> A communication space designed around exactly two connected people.

**Core promise:**

> Private communication between you and your person.

The public-facing security language should accurately describe the implemented architecture and should not promise absolute or impossible security guarantees.

---

# 99. Final Product Architecture

```text
                              QUEPII
                                │
          ┌─────────────────────┼─────────────────────┐
          │                     │                     │
       ANDROID                 iOS                   WEB
          │                     │                     │
     Biometrics             Face ID              WebAuthn
          │                     │                     │
          └─────────────────────┼─────────────────────┘
                                │
                         E2EE CLIENT LAYER
                                │
             ┌──────────────────┼──────────────────┐
             │                  │                  │
          Messages            Media              Calls
             │                  │                  │
          Text               Images             WebRTC
          Reactions          Videos             Audio
          Stickers           Voice              Video
          Snaps              Documents
             │
             ▼
                     TLS / WebSocket
             │
             ▼
                 QUEPII BACKEND
             │
     ┌───────┼────────┬──────────┐
     │       │        │          │
    Auth  Connection  Sync    Signaling
     │       │        │          │
     └───────┼────────┴──────────┘
             │
       ┌─────┼───────────────┐
       │     │               │
       ▼     ▼               ▼
 PostgreSQL Redis      Object Storage
 metadata  ephemeral   encrypted blobs

             │
             ▼
       Push Infrastructure
       ├── FCM
       ├── APNs
       └── Web Push

             │
             ▼
        TURN Infrastructure
             │
             ▼
        Encrypted WebRTC
```

---

# 100. Core Architectural Principle

The most important rule for Quepii is:

```text
                    USER A
                       │
                encrypt locally
                       │
                       ▼
                 ┌───────────┐
                 │ ciphertext│
                 └─────┬─────┘
                       │
                       ▼
                  QUEPII SERVER
                       │
                 route/store
                       │
                       ▼
                 ┌───────────┐
                 │ ciphertext│
                 └─────┬─────┘
                       │
                       ▼
                decrypt locally
                       │
                       ▼
                    USER B
```

The server facilitates the communication but should not need to become a trusted reader of the communication.

**This `PRODUCT_SPEC.md` is the product-level source of truth.** The next specifications should derive from it rather than independently redefining requirements.
