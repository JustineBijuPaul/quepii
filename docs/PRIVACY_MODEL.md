# Quepii Privacy Model

**Document:** `PRIVACY_MODEL.md`
**Product:** Quepii
**Document Type:** Normative Privacy & Data Protection Specification
**Status:** Implementation Baseline
**Audience:** Engineering, Security, Product, Infrastructure, QA, Compliance, Operations

---

## 1. Purpose

This document defines the privacy architecture and operational privacy requirements for Quepii.

Quepii is designed as a private, one-to-one communication platform where exactly two connected users communicate through an authenticated relationship.

The privacy model is based on the following principle:

> **Quepii should know as little as reasonably necessary to operate the service, while keeping private communication content inaccessible to the backend.**

Privacy is therefore not treated as a single encryption feature.

It covers:

* message confidentiality
* media confidentiality
* voice-note confidentiality
* call privacy
* metadata minimization
* identity privacy
* device privacy
* notification privacy
* presence privacy
* analytics privacy
* logging privacy
* support-access privacy
* retention
* deletion
* backups
* account closure
* device revocation
* security incidents
* third-party service exposure
* administrator access
* abuse prevention
* privacy-preserving defaults

This document complements:

* `PRODUCT_SPEC.md`
* `API_SPEC.md`
* `DEVICE_MODEL.md`
* `THREAT_MODEL.md`
* `CRYPTOGRAPHY_SPEC.md`
* `DATABASE_SPEC.md`
* `DATA_CLASSIFICATION.md`

It does not replace those documents.

---

# 2. Privacy Philosophy

Quepii follows seven primary privacy principles.

## 2.1 Privacy by Design

Privacy must be considered during feature design rather than added after implementation.

Every new feature must answer:

1. What information does it require?
2. Can the feature work without collecting that information?
3. Can the information remain only on the device?
4. Can the information be encrypted before leaving the device?
5. Does the backend actually need the information?
6. How long must the information exist?
7. Who can access it?
8. What happens when the user deletes it?
9. Does it introduce new metadata?
10. What happens if the backend is compromised?

---

# 3. Core Privacy Principles

## 3.1 Data Minimization

Collect only data required to:

* authenticate users
* establish the two-person relationship
* deliver encrypted communication
* provide requested features
* maintain service reliability
* prevent abuse
* meet necessary operational/security requirements

Do not collect data merely because it might be useful later.

---

## 3.2 Client-Side Privacy

Whenever practical, sensitive processing should occur on the trusted endpoint.

Examples:

* message encryption
* message decryption
* media encryption
* media decryption
* media-key handling
* local search
* biometric authentication
* app-lock decisions
* privacy-screen decisions
* sensitive previews
* cryptographic identity generation

The backend should not perform operations that require plaintext communication content.

---

## 3.3 Server-Side Blindness

The server should generally operate on:

* opaque identifiers
* encrypted payloads
* routing metadata
* delivery metadata
* limited operational metadata

The server should not receive:

* plaintext private messages
* plaintext voice notes
* plaintext private media
* plaintext snap contents
* private media encryption keys
* device private keys
* E2EE session secrets

---

# 4. Privacy Goals

Quepii privacy has four primary goals.

## 4.1 Content Privacy

A compromised backend database should not provide plaintext access to:

* messages
* images
* videos
* documents
* voice notes
* snaps
* shared private content

---

## 4.2 Identity Privacy

Quepii should avoid exposing unnecessary identity information to:

* other users
* administrators
* support personnel
* third-party services
* analytics providers

---

## 4.3 Metadata Minimization

Even when content is encrypted, metadata can reveal sensitive information.

Examples include:

* who communicates with whom
* when users communicate
* how frequently they communicate
* approximate message sizes
* device information
* IP addresses
* connection times
* presence
* call duration
* push-token associations

Quepii therefore minimizes metadata wherever technically possible.

---

## 4.4 Endpoint Privacy

Encryption cannot protect plaintext after it has reached a trusted endpoint.

Quepii must therefore provide endpoint protections such as:

* app lock
* biometric unlock
* encrypted local storage
* background-screen protection
* notification privacy
* device revocation
* session revocation
* local cryptographic key protection

---

# 5. Privacy Boundaries

The Quepii architecture contains several privacy boundaries.

```text
┌─────────────────────────────────────────────┐
│                 User Device                 │
│                                             │
│  Plaintext Message                          │
│        │                                    │
│        ▼                                    │
│  E2EE Encryption                            │
│        │                                    │
│        ▼                                    │
│  Ciphertext                                 │
└───────────────┬─────────────────────────────┘
                │
                │ TLS / WSS
                ▼
┌─────────────────────────────────────────────┐
│                 Quepii API                  │
│                                             │
│  Authentication                             │
│  Authorization                              │
│  Routing                                    │
│  Delivery                                   │
│  Metadata                                   │
│  Ciphertext                                 │
└───────────────┬─────────────────────────────┘
                │
                ▼
┌─────────────────────────────────────────────┐
│              Storage / Database             │
│                                             │
│  Ciphertext                                 │
│  Minimal metadata                            │
│  Security records                            │
└─────────────────────────────────────────────┘
```

The fundamental privacy boundary is:

```text
Plaintext
   ↓
Trusted Endpoint
   ↓
E2EE
   ↓
Untrusted / Semi-Trusted Infrastructure
```

---

# 6. Data Classification

Quepii data should be classified according to sensitivity.

## C0 — Public

Information intentionally made public.

Examples:

* public marketing pages
* public documentation
* publicly available product information

No authentication required.

---

## C1 — Internal

Operational information that does not contain private user content.

Examples:

* deployment identifiers
* non-sensitive application configuration
* service health information

Access should be limited to authorized personnel and systems.

---

## C2 — Sensitive

Information that could contribute to user profiling or account compromise.

Examples:

* account email
* display name
* device metadata
* push-token metadata
* approximate activity information
* security-event metadata
* IP address
* login timestamps

---

## C3 — Confidential

Information that could reveal relationships or private behavior.

Examples:

* connection relationships
* message metadata
* communication timestamps
* call metadata
* presence information
* encrypted message envelopes
* encrypted media metadata

---

## C4 — Restricted

Highly sensitive operational information.

Examples:

* access tokens
* refresh tokens
* authentication recovery information
* security logs containing account identifiers
* administrator investigation data
* incident-response artifacts

---

## C5 — Cryptographic Secrets

Secrets that must remain inside trusted security boundaries.

Examples:

* device private keys
* E2EE session secrets
* media encryption keys before distribution
* recovery secrets
* biometric-unlock protected key material

C5 secrets must never be intentionally transmitted to Quepii backend systems.

---

# 7. Data Ownership Model

Quepii distinguishes between:

```text
User-owned content
Service-required metadata
Security metadata
Operational telemetry
```

## 7.1 User Content

Includes:

* messages
* media
* voice notes
* snaps
* shared content
* stickers created by the user

Content should be encrypted before server-side storage.

---

## 7.2 Service Metadata

Includes:

* account identifiers
* device identifiers
* connection state
* delivery state
* timestamps required for service operation

This information should be minimized.

---

## 7.3 Security Metadata

Includes:

* authentication events
* device registrations
* device revocations
* suspicious activity
* rate-limit events
* security alerts

Security metadata may need longer retention than ordinary application metadata, but retention must still be limited.

---

# 8. Account Privacy

## 8.1 Account Identifier

Every account receives an opaque internal identifier.

Example:

```text
user_id = UUID
```

Do not expose sequential database IDs.

---

## 8.2 Public Profile

The profile should contain only information intentionally shared with the connected partner.

Example:

```text
display_name
profile_photo
```

The backend must not automatically expose:

* email address
* phone number
* IP address
* internal IDs
* device information
* security state

---

# 9. Phone Number Privacy

If phone numbers are used for authentication:

* store them securely
* never expose them through normal profile APIs
* avoid returning them to the partner unless explicitly required
* avoid using them as public identifiers
* avoid logging complete phone numbers

Logs should use a redacted representation where necessary.

Example:

```text
+91******1234
```

---

# 10. Email Privacy

Email addresses should be treated as sensitive account information.

They should not be:

* included in public profiles
* included in WebSocket events
* included in analytics payloads
* included in notification text
* included in normal application logs

---

# 11. One-to-One Relationship Privacy

Quepii has a strict two-person relationship model.

```text
User A
  │
  │ one active connection
  ▼
User B
```

The connection itself is sensitive metadata.

The system must not expose a user's connection information to unrelated users.

---

# 12. Connection Privacy

Connection records should contain:

```text
connection_id
user_a_id
user_b_id
status
created_at
updated_at
```

The API must enforce:

```text
requesting_user ∈ {user_a, user_b}
```

before returning connection information.

---

# 13. Invite Privacy

Connection invitations are highly sensitive.

Invite tokens must be:

* random
* high entropy
* short lived
* single use
* revocable
* bound to the inviter
* invalid after successful redemption

Do not use:

```text
/user/123/invite
```

or predictable identifiers.

Prefer:

```text
opaque_random_invite_token
```

---

# 14. QR Code Privacy

QR codes should contain only short-lived invitation material.

They must not contain:

* plaintext account information
* email
* phone number
* message content
* private keys
* long-term authentication credentials

Example conceptual payload:

```text
que:invite:<opaque-token>
```

The token itself must not be sufficient to access the account.

---

# 15. Messaging Privacy

Messages are classified as highly sensitive user content.

## Required behavior

```text
User A writes plaintext
        ↓
Local E2EE encryption
        ↓
Ciphertext
        ↓
Backend
        ↓
Recipient device
        ↓
Local decryption
        ↓
Plaintext
```

The backend must never require plaintext message content.

---

# 16. Message Metadata Privacy

Even when messages are encrypted, metadata must be minimized.

Potential metadata:

```text
message_id
sender_device_id
recipient_device_id
created_at
delivery_state
ciphertext_size
```

Avoid unnecessary metadata such as:

```text
message_type_description
keyword
language
sentiment
topic
plaintext_preview
```

unless explicitly required by a future privacy-reviewed feature.

---

# 17. Server-Side Message Search

Server-side plaintext search is prohibited.

Do not implement:

```text
GET /messages?search=love
```

against plaintext message data.

Preferred:

```text
Local message database
        ↓
Local encrypted search/index
```

The device performs search locally.

---

# 18. Message Previews

Server-side message previews are prohibited.

Do not store:

```text
last_message_text
message_preview
notification_text
```

in plaintext.

If a UI requires a local preview:

```text
ciphertext
    ↓
device decrypts
    ↓
local preview
```

---

# 19. Delivery Receipts

Delivery metadata should be minimized.

Allowed:

```text
delivered
read
timestamp
```

The backend should not store unnecessary behavioral analytics around every message.

---

# 20. Read Receipts

Read receipts should be treated as communication metadata.

They must:

* be available only to authorized participants
* not be publicly exposed
* not be included in analytics by default
* not be retained longer than operationally necessary

---

# 21. Media Privacy

All private media must be encrypted before upload.

Examples:

* images
* videos
* documents
* audio
* voice notes
* attachments

Architecture:

```text
Original media
     ↓
Generate random media key
     ↓
AEAD encryption
     ↓
Encrypted blob
     ↓
Upload
```

The backend stores the encrypted blob.

---

# 22. Media Metadata

Media metadata can leak sensitive information even when the file is encrypted.

The client should consider removing unnecessary embedded metadata before encryption.

Examples:

* GPS coordinates
* camera model
* EXIF timestamps
* device identifiers
* embedded thumbnails

Unless the feature explicitly requires it, Quepii should strip location metadata from photos before encryption/upload.

---

# 23. Media Encryption Keys

Media encryption keys are highly sensitive.

The server must not possess unrestricted access to them.

The media key should be distributed through the authenticated E2EE channel.

Conceptually:

```text
Media
 ↓
Random media key
 ↓
Encrypt media
 ↓
Encrypt/wrap media key using E2EE
 ↓
Send encrypted key through message
```

---

# 24. Voice Notes

Voice notes must follow the same privacy model as messages and media.

Pipeline:

```text
Record locally
    ↓
Local encryption
    ↓
Encrypted upload
    ↓
Encrypted storage
    ↓
Authorized recipient
    ↓
Local decryption
```

The server must not transcribe private voice notes by default.

---

# 25. Automatic Transcription

Automatic transcription is privacy-sensitive.

If introduced:

* transcription should preferably occur locally
* plaintext audio must not be sent to third-party transcription services without explicit user consent
* transcription output should receive the same privacy classification as the original content
* users should be informed before enabling cloud processing

Default:

```text
Automatic cloud transcription = OFF
```

---

# 26. Snaps

Snaps are temporary content.

Privacy requirements:

* encrypted at creation
* encrypted during transport
* encrypted at rest
* expiration enforced by server and clients
* deletion scheduled immediately after expiration
* expired encryption material should become inaccessible
* expired content must not remain in normal user-accessible storage

---

# 27. Snap Expiration

Expiration must not rely only on client-side deletion.

The server should enforce:

```text
expires_at
```

and reject access after expiration.

However:

> Server-side expiration cannot guarantee that a recipient has not already copied the content.

Users must be informed of this limitation.

---

# 28. Screenshots

Quepii may attempt platform-supported screenshot restrictions.

Examples:

* Android secure window
* iOS privacy protections where available
* Web browser limitations

However, no application can guarantee prevention of:

* external camera capture
* screen recording performed outside controllable APIs
* another device photographing the screen

Therefore:

```text
Screenshot prevention = defense-in-depth
```

not an absolute privacy guarantee.

---

# 29. Audio and Video Call Privacy

Calls use WebRTC.

The architecture should minimize exposure of call media to backend infrastructure.

Preferred path:

```text
User A
   │
   │ encrypted WebRTC media
   ▼
User B
```

When direct connectivity is unavailable:

```text
User A
   │
   │ encrypted media
   ▼
TURN relay
   │
   │ encrypted media
   ▼
User B
```

TURN should relay packets, not decrypt application media.

---

# 30. Call Metadata

The backend may require limited metadata such as:

```text
call_id
participants
start_time
end_time
status
```

Do not store:

* call audio
* call video
* decrypted media
* unnecessary behavioral profiles

unless the user explicitly requests a feature requiring storage.

---

# 31. Presence Privacy

Presence is sensitive behavioral information.

Examples:

* online
* offline
* last seen
* typing
* recording
* calling

Default design should expose presence only to the connected partner.

Do not expose a user's presence to unrelated accounts.

---

# 32. Last Seen

`last_seen` should be approximate rather than unnecessarily precise where possible.

Avoid exposing exact server timestamps unless required.

Example:

```text
Active recently
Active today
Offline
```

may provide more privacy than:

```text
Last seen 09:42:17.231
```

---

# 33. Typing Indicators

Typing indicators should be:

* ephemeral
* realtime
* not persisted
* not included in analytics
* not included in audit logs

They should disappear automatically after timeout.

---

# 34. Push Notification Privacy

Push notifications are a significant privacy boundary.

Never send plaintext private content through notification payloads by default.

Avoid:

```text
"John: I love you ❤️"
```

Prefer:

```text
"You have a new message"
```

or a generic notification.

---

# 35. Notification Lock-Screen Privacy

The application should provide a setting such as:

```text
Notification Privacy

○ Show message preview
○ Hide message preview
○ Hide sender and message
```

Recommended default:

```text
Hide private message content
```

The exact platform behavior remains subject to OS notification settings.

---

# 36. Push Tokens

Push tokens are device-specific sensitive metadata.

Requirements:

* associate token with device
* revoke token when device is revoked
* replace stale tokens
* never expose tokens to users
* never include them in analytics
* do not log full tokens

---

# 37. Biometric Privacy

Biometric data must not be collected by Quepii.

Quepii should use operating-system biometric APIs.

Examples:

```text
Android BiometricPrompt
iOS LocalAuthentication
```

Quepii should receive only an authentication result.

It must not receive:

* fingerprint images
* facial templates
* biometric raw data

---

# 38. App Lock

App lock should operate locally.

Example:

```text
App launch
    ↓
Local lock state
    ↓
Biometric authentication
    ↓
Unlock local encryption key
    ↓
Open private data
```

The backend should not be contacted merely to determine whether the local privacy lock can open.

---

# 39. Background Privacy

When the application moves to the background:

* hide sensitive content from previews
* clear sensitive overlays where possible
* prevent recent-apps screenshots where supported
* display privacy-safe UI

Example:

```text
Application Backgrounded
        ↓
Privacy overlay
        ↓
Sensitive content hidden
```

---

# 40. Face-Down Privacy

If technically supported by a target platform/device, Quepii may use a face-down gesture or sensor event to trigger a local privacy state.

Possible behavior:

```text
Face-down detected
       ↓
Privacy mode
       ↓
Sensitive screen hidden
```

This must be treated as an optional convenience feature.

It must not be considered a security boundary.

---

# 41. Web Privacy

Web Quepii must use:

```text
HTTPS
WSS
Web Crypto
WebAuthn where appropriate
Secure cookies
CSP
HSTS
```

Avoid storing long-lived private cryptographic secrets in:

```text
localStorage
sessionStorage
URL parameters
```

Private key handling must follow `CRYPTOGRAPHY_SPEC.md` and `DEVICE_MODEL.md`.

---

# 42. Browser Privacy Boundary

Every browser profile/context should be treated as an independent device endpoint.

For example:

```text
Chrome Profile A → Device A
Chrome Profile B → Device B
Firefox → Device C
```

This prevents accidental assumptions that all browser sessions share the same trusted cryptographic identity.

---

# 43. Local Data Privacy

The client should maintain an encrypted local database/cache where practical.

Potential local data:

* encrypted messages
* decrypted message cache
* media references
* local settings
* cryptographic state
* session state

Sensitive local data should be protected using platform security facilities.

---

# 44. Local Plaintext Minimization

Plaintext should exist in memory only for as long as necessary.

Avoid:

```text
persistent plaintext message cache
plaintext diagnostic logs
plaintext crash reports
plaintext temporary files
```

Sensitive buffers should be released as soon as practical.

---

# 45. Clipboard Privacy

Copying sensitive information to the system clipboard can create unintended disclosure.

Quepii should:

* avoid copying sensitive data automatically
* clear application-generated clipboard content where platform support permits
* warn users when copying highly sensitive information where appropriate

---

# 46. URL Privacy

Sensitive information must never be placed in URLs.

Do not place:

```text
message text
access tokens
refresh tokens
private keys
media keys
invite secrets
```

in query parameters.

---

# 47. Logging Privacy

Logs are one of the most common sources of accidental privacy leakage.

Production logs must not contain:

* plaintext messages
* plaintext media
* private keys
* session secrets
* refresh tokens
* authentication credentials
* biometric information
* complete push tokens
* media encryption keys
* full invite tokens

---

# 48. Safe Logging

Prefer:

```text
user_id_hash
device_id
request_id
operation
status
error_code
latency
```

over:

```text
email
phone
message text
authorization header
cookie
plaintext content
```

---

# 49. Error Messages

Errors must not disclose sensitive internal information.

Avoid:

```text
User 7f9c... does not exist
```

when it can be used for account enumeration.

Prefer:

```text
Unable to complete request
```

where appropriate.

---

# 50. Crash Reporting

Crash reporting must be privacy-aware.

Crash reports should exclude:

* message plaintext
* media contents
* private keys
* authentication tokens
* decrypted content
* private conversation identifiers where unnecessary

Before enabling a third-party crash-reporting system, perform a privacy review.

---

# 51. Analytics

Analytics must not capture private communication content.

Prohibited analytics:

```text
message text
message sentiment
message keywords
voice content
media contents
private conversation transcripts
```

Unless explicitly introduced as a separately consented feature, such data must never be sent to analytics systems.

---

# 52. Product Analytics

Allowed examples:

```text
app_opened
login_success
connection_created
message_sent
call_started
media_upload_started
```

But events should use minimum necessary information.

For example:

```json
{
  "event": "message_sent"
}
```

is preferable to:

```json
{
  "event": "message_sent",
  "text": "private message contents..."
}
```

---

# 53. Behavioral Profiling

Quepii should not create user profiles based on private conversations.

Do not infer or persist:

* relationship quality
* emotional state
* personality
* interests
* political views
* health information
* sexual information
* religious beliefs

from private communication content.

---

# 54. AI Features

AI processing introduces additional privacy risk.

Any future AI feature must define:

1. Where inference occurs
2. Whether plaintext content leaves the device
3. Whether a third party receives content
4. Whether prompts are retained
5. Whether outputs are retained
6. Whether data is used for model training
7. Whether the feature is opt-in
8. Whether the feature can operate locally

Default:

```text
Private communication → no AI processing
```

unless the user explicitly activates a feature with clearly disclosed processing.

---

# 55. Third-Party Services

Third-party services should receive only the minimum required data.

Potential providers:

* push notification providers
* TURN infrastructure
* object storage
* monitoring
* crash reporting
* email/SMS providers

Before integration, determine:

```text
What data is sent?
Why is it sent?
Where is it processed?
How long is it retained?
Can the provider use it for training/advertising?
Can Quepii disable unnecessary collection?
```

---

# 56. Third-Party Data Boundary

The following should never be sent to third-party analytics or infrastructure providers unnecessarily:

* plaintext messages
* plaintext media
* E2EE private keys
* E2EE session secrets
* media keys
* private conversation contents

---

# 57. IP Address Privacy

IP addresses are operationally sensitive.

They may be temporarily required for:

* authentication security
* abuse prevention
* rate limiting
* fraud detection
* infrastructure security
* incident investigation

They should not be used for unrelated profiling.

Retention must be limited.

---

# 58. Location Privacy

Quepii should not require precise location for core messaging.

Location should be:

```text
OFF by default
```

unless a future feature explicitly requires it.

If location sharing is implemented:

* user must initiate sharing
* recipient must be explicit
* duration must be configurable
* sharing must be revocable
* location must be encrypted
* historical location should not be retained unnecessarily

---

# 59. Contacts Privacy

Contact discovery should not be enabled by default.

If contact discovery is introduced:

* request explicit permission
* minimize uploaded information
* use privacy-preserving matching where practical
* avoid storing a permanent address book copy
* provide clear deletion behavior

---

# 60. Device Privacy

Device information is sensitive.

Do not expose unnecessarily:

```text
IMEI
serial number
MAC address
advertising ID
hardware fingerprint
```

Quepii should prefer application-generated device identifiers.

---

# 61. Device Revocation

When a device is revoked:

```text
Device status → revoked
Sessions → invalidated
Push tokens → invalidated
Future E2EE delivery → blocked
```

The partner should receive an appropriate security notification where required.

---

# 62. Stolen Device

A stolen device creates an endpoint compromise risk.

Quepii should support:

* remote session revocation
* device revocation
* push-token revocation
* re-verification
* security notifications
* local app lock

However:

> Remote revocation cannot guarantee deletion of plaintext already exposed on the stolen device.

---

# 63. Account Deletion

Account deletion must be explicit.

The deletion flow should identify:

```text
Account
Devices
Sessions
Connections
Messages
Media
Push tokens
Security metadata
Backups
Local-device state
```

---

# 64. Account Deletion Architecture

Deletion should be divided into:

```text
Immediate revocation
        ↓
Access termination
        ↓
Content deletion
        ↓
Storage deletion
        ↓
Backup expiry
        ↓
Residual metadata cleanup
```

---

# 65. Immediate Account Revocation

At deletion request:

1. disable authentication
2. revoke sessions
3. revoke devices
4. revoke push tokens
5. invalidate active access credentials
6. prevent new message delivery
7. prevent new media access

This should happen before asynchronous cleanup.

---

# 66. Message Deletion

Message deletion semantics must distinguish:

```text
Delete locally
Delete for me
Delete for both
Server retention expiry
Account deletion
```

A feature must clearly define which copies are removed.

---

# 67. Deletion of E2EE Content

When server-side ciphertext is deleted:

```text
ciphertext inaccessible
```

However, deletion does not guarantee removal from:

* screenshots
* exported files
* backups outside Quepii
* recipient devices
* OS caches
* external recordings

The UI should not promise impossible deletion guarantees.

---

# 68. Cryptographic Erasure

Where appropriate, Quepii may use cryptographic erasure.

If encrypted content becomes permanently inaccessible because the required encryption key is destroyed, the content may become practically unrecoverable.

However, cryptographic erasure must not be represented as a universal replacement for physical deletion requirements.

---

# 69. Backup Privacy

Backups are a critical privacy boundary.

Backups must not silently reintroduce plaintext access.

Preferred model:

```text
Encrypted application data
        ↓
Encrypted backup
```

Where E2EE recovery is supported, recovery secrets must remain under the user's control.

---

# 70. Backup Retention

Backups should have explicit retention rules.

Example policy:

```text
Active data
    ↓
Deleted
    ↓
Removed from primary storage
    ↓
Removed from active replicas
    ↓
Expires from backups according to retention window
```

Exact retention periods must be configured based on infrastructure and legal requirements.

---

# 71. Database Privacy

Database access must follow least privilege.

Application services should receive only the permissions they require.

Examples:

```text
API service
Messaging service
Media service
Security service
Worker service
```

should not automatically have unrestricted database access.

---

# 72. Database Encryption

Sensitive server-side data should be protected through:

* encryption in transit
* encryption at rest
* restricted database access
* secret management
* key rotation
* backups with equivalent protection

Encryption at rest does not replace application-level E2EE.

---

# 73. Redis Privacy

Redis may contain temporary information such as:

* presence
* WebSocket state
* rate-limit counters
* ephemeral call state
* temporary invite state

Do not use Redis as a permanent store for private communication content.

Avoid storing plaintext private content in Redis.

---

# 74. Object Storage Privacy

Object storage should contain encrypted blobs.

Recommended architecture:

```text
Client
 ↓
Encrypt
 ↓
Object Storage
```

Not:

```text
Client
 ↓
Plaintext upload
 ↓
Object Storage encryption only
```

Server-side storage encryption protects infrastructure at rest but does not provide application-level E2EE.

---

# 75. Administrator Privacy

Administrators must not have unrestricted access to private content.

Administrative dashboards should not provide:

```text
Read message
View private media
Listen to voice notes
Decrypt conversation
```

by default.

---

# 76. Support Access

Support personnel should operate using metadata wherever possible.

For example:

```text
Connection status
Device status
Delivery status
Error code
Request ID
```

instead of:

```text
Message content
Media content
Voice notes
```

---

# 77. Break-Glass Access

If emergency administrative access is ever required, it must have:

* explicit authorization
* narrow scope
* short duration
* audit logging
* reason
* approval workflow
* automatic expiry

However, the preferred architecture should make plaintext content unavailable to administrators even during normal support operations.

---

# 78. Privacy-Preserving Moderation

Because Quepii uses E2EE, server-side content moderation cannot inspect normal private communication.

Abuse systems should instead rely on:

* user reports
* rate limiting
* account/device signals
* authentication abuse controls
* metadata required for security
* voluntary user-submitted evidence

If a user reports a message, the client may allow the user to explicitly submit selected content for investigation.

This must be an explicit user action.

---

# 79. User Reporting

A report should contain only the information necessary to investigate.

Example:

```text
report_id
reporter_id
reported_user_id
reason
selected_content
created_at
```

Selected content should not automatically mean the entire conversation.

---

# 80. Privacy of Reports

Reports can contain highly sensitive material.

They require:

* restricted access
* encryption
* audit logging
* limited retention
* strict administrator permissions

---

# 81. Security Event Privacy

Security events may contain sensitive metadata.

Examples:

```text
login
failed_login
new_device
device_revoked
new_session
verification_changed
suspicious_activity
```

Security logs should use opaque identifiers where possible.

---

# 82. Audit Logs

Audit logs should record administrative and security actions.

Example:

```text
actor
action
resource_type
resource_id
timestamp
result
request_id
```

Avoid storing private content in audit records.

---

# 83. Privacy of Audit Logs

Audit logs should be:

* append-oriented
* access controlled
* integrity protected
* monitored
* retained only as long as required
* excluded from normal product analytics

---

# 84. Data Retention Model

Every data category must have a defined retention policy.

Conceptually:

| Data                       | Default Principle                                     |
| -------------------------- | ----------------------------------------------------- |
| Private message ciphertext | Until user/content deletion or defined retention rule |
| Media ciphertext           | Until deletion/expiration                             |
| Snap ciphertext            | Until expiration                                      |
| Presence                   | Ephemeral                                             |
| Typing indicators          | Ephemeral                                             |
| Push tokens                | Until invalid/revoked                                 |
| Sessions                   | Until expiration/revocation                           |
| Security events            | Limited security retention                            |
| Analytics                  | Minimum required                                      |
| Logs                       | Minimum operational retention                         |
| Backups                    | Defined backup lifecycle                              |
| Private keys               | Endpoint-only                                         |

Exact durations must be specified in the deployment's retention configuration and applicable legal requirements.

---

# 85. Data Retention Rules

Every new table or persistent storage object must answer:

```text
Why does this data exist?
Who needs it?
How long does it exist?
What event deletes it?
What happens to backups?
```

No persistent table should be created without a retention owner.

---

# 86. Metadata Retention

Metadata should generally have shorter retention than user-requested content unless required for:

* security
* abuse prevention
* reliability
* legal obligations

---

# 87. Ephemeral Data

The following should preferably be ephemeral:

* typing indicators
* presence heartbeats
* temporary call signaling
* temporary upload sessions
* short-lived invite tokens
* WebSocket state
* rate-limit counters
* temporary verification challenges

---

# 88. Data Deletion Jobs

Deletion should be asynchronous where required.

Example:

```text
Deletion request
       ↓
Immediate access revocation
       ↓
Deletion job
       ↓
Primary DB
       ↓
Object storage
       ↓
Caches
       ↓
Search indexes
       ↓
Analytics references
       ↓
Backup lifecycle
```

Deletion jobs must be idempotent.

---

# 89. Deletion Failures

If deletion fails:

* access must remain revoked
* the system must retry
* failure must be observable
* administrators must be alerted where appropriate
* deleted data must not silently become accessible again

---

# 90. Data Export

If account export is supported, exported content must be:

* generated securely
* encrypted in transit
* access controlled
* short-lived
* automatically expired
* protected against unauthorized sharing

Export URLs must be signed and short-lived.

---

# 91. Exported E2EE Content

Export behavior must not accidentally expose server-side private keys.

The export system should define whether it contains:

```text
decrypted user content
ciphertext
metadata
```

and must clearly communicate the security implications.

---

# 92. Privacy Settings

Quepii should expose privacy controls such as:

```text
App Lock
Biometric Unlock
Notification Privacy
Read Receipts
Typing Indicators
Last Seen
Online Status
Screenshot Protection where supported
Media Auto-Download
Link Preview
Contact Discovery
Location Sharing
```

Privacy-sensitive defaults should favor less exposure.

---

# 93. Link Previews

Social-media links create a privacy risk because generating previews may require contacting third-party servers.

A link such as:

```text
https://instagram.com/...
```

should not automatically cause a third-party service to receive the user's private conversation context.

Preferred approaches:

* client-side preview retrieval
* explicit preview generation
* privacy-preserving proxy with careful review
* no preview

---

# 94. Social Media Sharing

Shared links should remain encrypted as message content.

Quepii should not infer:

```text
"You shared Instagram, therefore you are interested in X."
```

and send that information to analytics.

---

# 95. URL and Metadata Leakage

Do not place private conversation identifiers into:

* social links
* public share URLs
* notification URLs
* analytics URLs
* third-party tracking URLs

---

# 96. Privacy-Preserving Deep Links

Deep links should contain only opaque short-lived identifiers.

Example:

```text
quepii://invite/<opaque-token>
```

Do not encode:

```text
email
phone
message
private key
access token
```

inside deep links.

---

# 97. Session Privacy

Sessions must be:

* device-bound
* short-lived where appropriate
* revocable
* rotated
* securely stored

Refresh credentials must never be exposed in URLs or logs.

---

# 98. Session Revocation

When a session is revoked:

```text
Session invalid
Access denied
Realtime connection closed
Push association invalidated where applicable
```

---

# 99. Authentication Privacy

Authentication systems should avoid account enumeration.

For sensitive authentication operations, response behavior should be sufficiently uniform to avoid revealing whether an account exists.

---

# 100. Password Privacy

If passwords are supported:

* never store plaintext passwords
* use an appropriate password hashing algorithm
* use unique salts
* apply rate limiting
* support credential rotation
* never log passwords

---

# 101. Recovery Privacy

Account recovery can weaken E2EE if designed incorrectly.

Recovery systems must distinguish:

```text
Account recovery
```

from:

```text
E2EE private-key recovery
```

Recovering an account must not automatically grant the server access to existing E2EE plaintext.

---

# 102. Recovery Secrets

If users can recover E2EE identity keys:

* recovery secrets must be user-controlled
* server access must be minimized
* recovery mechanisms must be documented
* loss of recovery material must have clearly defined consequences

---

# 103. Multi-Device Privacy

Each device is a separate security endpoint.

Example:

```text
User A
 ├── Android A1
 ├── iPhone A2
 └── Web A3
```

Each device may have different:

* sessions
* cryptographic state
* push tokens
* local caches
* verification state

---

# 104. Device Privacy

A user must be able to view:

```text
Device name
Platform
Last active
Verification state
```

and revoke a device.

The UI should avoid displaying unnecessarily invasive hardware information.

---

# 105. Device Verification

Device verification is essential to prevent silent key substitution.

Verification should be:

* explicit
* understandable
* authenticated
* revocable
* auditable

---

# 106. Key Change Warnings

If a trusted cryptographic identity changes unexpectedly, Quepii should warn the affected user.

Example:

```text
Security alert:
Your partner's security identity changed.
Verify the connection before sending sensitive information.
```

Do not silently hide significant cryptographic identity changes.

---

# 107. Privacy and Security Notifications

Security notifications should avoid leaking sensitive content.

Good:

```text
A new device was added to your account.
```

Bad:

```text
John added a new iPhone while discussing private conversation X.
```

---

# 108. Network Privacy

All network communication must use secure transport.

Required:

```text
HTTPS
WSS
TLS
```

Do not transmit private data over plaintext HTTP.

---

# 109. TLS vs E2EE

TLS protects:

```text
Device ↔ Server
```

E2EE protects:

```text
Sender Device ↔ Recipient Device
```

Both are required.

TLS does not replace E2EE.

---

# 110. Server Compromise Model

If an attacker obtains:

* database contents
* object storage
* Redis data
* normal application logs

they should not automatically obtain:

* plaintext messages
* plaintext media
* private keys
* E2EE session secrets

Metadata may still be exposed depending on the compromised infrastructure.

Therefore:

> E2EE protects content; metadata minimization reduces secondary privacy exposure.

---

# 111. Endpoint Compromise Model

If a user's device is compromised:

```text
E2EE cannot guarantee plaintext secrecy.
```

An attacker controlling the endpoint may access:

* plaintext messages
* decrypted media
* screenshots
* local keys
* active sessions

Quepii should mitigate this through:

* app lock
* biometric protection
* secure storage
* device revocation
* session revocation
* OS security APIs

---

# 112. Insider Threat

Employees and administrators must not have routine access to private communication content.

Controls include:

* least privilege
* role separation
* audit logging
* restricted production access
* break-glass controls
* infrastructure segmentation
* secret management

---

# 113. Development Environment Privacy

Production user data must not be copied into development environments unless explicitly authorized and appropriately sanitized.

Never use production:

```text
messages
media
authentication secrets
private keys
```

in developer environments.

---

# 114. Test Data

Testing should use synthetic data.

Example:

```text
User A
User B
Test message
```

Do not use real private conversations for automated tests.

---

# 115. Staging Environment

Staging should use:

* separate credentials
* separate encryption keys
* separate databases
* separate object storage
* separate push credentials where practical

Production data must not silently appear in staging.

---

# 116. Secrets Management

Secrets must be stored in a dedicated secrets-management mechanism.

Examples:

* database credentials
* JWT signing secrets
* API keys
* TURN credentials
* cloud credentials

Do not commit secrets into Git.

---

# 117. Source Code Privacy

Repositories must not contain:

* production passwords
* private keys
* user exports
* database dumps
* message content
* authentication tokens

Secret scanning should run in CI.

---

# 118. CI/CD Privacy

CI systems must avoid exposing:

* production environment variables
* signing keys
* database credentials
* E2EE secrets
* user data

Build logs must be scanned for accidental secret disclosure.

---

# 119. Monitoring Privacy

Monitoring systems should collect only operational information required for:

* availability
* performance
* reliability
* security

Avoid sending raw user content into monitoring platforms.

---

# 120. Metrics Privacy

Prefer aggregate metrics:

```text
messages_sent_count
active_connections
call_failure_rate
upload_failure_rate
```

over per-user behavioral profiles.

---

# 121. Privacy-Preserving Error Tracking

An error event should look conceptually like:

```json
{
  "error_code": "MEDIA_UPLOAD_FAILED",
  "platform": "android",
  "app_version": "1.4.0"
}
```

rather than:

```json
{
  "message": "I am sending my passport to you...",
  "user": "..."
}
```

---

# 122. Privacy Review for New Features

Every new feature must pass a privacy review.

Required questions:

```text
1. What new data is collected?
2. Is collection necessary?
3. Can it remain local?
4. Can it remain encrypted?
5. Who can access it?
6. How long is it retained?
7. Is third-party processing involved?
8. Does it affect metadata privacy?
9. Does it affect E2EE?
10. How does deletion work?
```

---

# 123. Privacy Impact Assessment

For high-risk features, perform a dedicated privacy impact assessment.

Examples:

* AI processing
* contact discovery
* location sharing
* cloud backups
* account recovery
* conversation search
* moderation systems
* transcription
* behavioral analytics

---

# 124. Privacy Change Classification

Changes should be categorized as:

### Low

No new user data.

### Medium

New metadata or operational processing.

### High

New sensitive data or third-party processing.

### Critical

Changes to:

* E2EE
* cryptographic keys
* private content exposure
* account recovery
* administrator access

Critical privacy changes require security review before release.

---

# 125. Privacy Invariants

The following are mandatory system invariants.

## P-INV-001

The server must never require plaintext private messages.

## P-INV-002

Private media must be encrypted before server storage.

## P-INV-003

Private cryptographic keys must remain on trusted endpoints.

## P-INV-004

Push notifications must not contain private message plaintext by default.

## P-INV-005

Private content must not be sent to analytics.

## P-INV-006

Private content must not appear in logs.

## P-INV-007

Unrelated users must not obtain connection metadata.

## P-INV-008

Presence must not be globally visible by default.

## P-INV-009

Administrative users must not have routine plaintext access to conversations.

## P-INV-010

Revoked devices must not receive future private content.

## P-INV-011

Deleted accounts must immediately lose authentication access.

## P-INV-012

Deletion operations must be idempotent.

## P-INV-013

Sensitive secrets must never appear in URLs.

## P-INV-014

Sensitive content must not be processed by third-party services without an explicit architectural and privacy decision.

---

# 126. Privacy Failure Behavior

When privacy-sensitive infrastructure fails:

```text
Fail closed
```

Examples:

### Key service unavailable

Do not fall back to plaintext.

### Encryption unavailable

Do not upload plaintext.

### Authorization unavailable

Do not expose private content.

### Device verification unavailable

Do not silently downgrade security.

### Privacy settings unavailable

Use the safer default.

---

# 127. Privacy Downgrade Prevention

The application must not silently downgrade:

```text
E2EE → plaintext
secure storage → plaintext storage
private notification → plaintext notification
verified device → unverified device
```

Any security/privacy downgrade must be explicit and visible where appropriate.

---

# 128. Data Access Matrix

| Data               |        User |     Partner |            Admin | Analytics |   Backend |
| ------------------ | ----------: | ----------: | ---------------: | --------: | --------: |
| Profile            |         Own |     Limited |          Limited |        No |       Yes |
| Message plaintext  |         Yes |         Yes |               No |        No |        No |
| Message ciphertext | Own devices | Own devices |               No |        No |       Yes |
| Media plaintext    |         Yes |         Yes |               No |        No |        No |
| Media ciphertext   | Own devices | Own devices |               No |        No |       Yes |
| Device metadata    |         Own |     Limited | Security-limited |        No |       Yes |
| Presence           |         Own |         Yes |               No |        No | Temporary |
| Push token         |  Own device |          No |               No |        No |       Yes |
| Private key        |  Own device |          No |               No |        No |        No |
| Security events    |     Limited |          No |       Authorized |        No |       Yes |
| Audit logs         |          No |          No |       Authorized |        No |       Yes |

---

# 129. Privacy-Safe Architecture

The preferred architecture is:

```text
                 ┌───────────────────┐
                 │   User Device A   │
                 │                   │
                 │ Plaintext         │
                 │ Private Keys      │
                 │ Local DB          │
                 └─────────┬─────────┘
                           │
                     E2EE + TLS
                           │
                           ▼
                 ┌───────────────────┐
                 │   Quepii Backend  │
                 │                   │
                 │ Auth              │
                 │ Routing           │
                 │ Ciphertext        │
                 │ Minimal Metadata  │
                 └─────────┬─────────┘
                           │
                     E2EE + TLS
                           │
                           ▼
                 ┌───────────────────┐
                 │   User Device B   │
                 │                   │
                 │ Private Keys      │
                 │ Local DB          │
                 │ Plaintext         │
                 └───────────────────┘
```

---

# 130. Privacy vs Functionality Trade-offs

Privacy may restrict certain features.

Examples:

### Server-side search

High functionality:

```text
Server searches all messages
```

Privacy-preserving alternative:

```text
Device searches local database
```

### AI moderation

High functionality:

```text
Server reads messages
```

Privacy-preserving alternative:

```text
User reports selected content
```

### Message previews

High convenience:

```text
Push contains plaintext
```

Privacy-preserving alternative:

```text
Generic notification
```

### Cloud transcription

High convenience:

```text
Audio → third-party AI
```

Privacy-preserving alternative:

```text
Local transcription
```

Privacy-sensitive trade-offs must be documented before implementation.

---

# 131. User Transparency

Privacy controls must be understandable.

Avoid technical explanations such as:

```text
AEAD envelope encryption enabled.
```

Prefer:

```text
Your messages are encrypted before leaving your device.
```

Detailed technical documentation may exist separately for advanced users.

---

# 132. Privacy Dashboard

A future privacy dashboard may display:

```text
Encryption
Devices
Sessions
Connected partner
Notification privacy
App lock
Permissions
Data usage
Account deletion
```

The dashboard should avoid exposing unnecessary sensitive metadata.

---

# 133. Permission Model

Request permissions only when required.

Potential permissions:

```text
Camera
Microphone
Photos
Notifications
Contacts
Location
```

Each permission must have:

* clear purpose
* minimal scope
* graceful denial behavior
* revocation handling

---

# 134. Camera Privacy

Camera access must occur only when a feature requiring camera access is active.

Do not access the camera in the background.

---

# 135. Microphone Privacy

Microphone access must be restricted to:

* voice-note recording
* active calls
* explicitly authorized features

Background microphone access must not occur unexpectedly.

---

# 136. Photo Library Privacy

Where platform APIs support limited photo selection, Quepii should prefer selecting individual photos rather than requesting unrestricted library access.

---

# 137. Location Permission

Location access should not be requested for:

* messaging
* calls
* profile creation
* basic account registration

unless a future feature specifically requires it.

---

# 138. Contact Permission

Contact access should not be required for:

* account registration
* messaging
* calls
* receiving invites

unless a contact-discovery feature is explicitly enabled.

---

# 139. Privacy-Preserving Defaults

Recommended defaults:

```text
E2EE                         ON
Message preview              OFF
Read receipts                ON / user configurable
Typing indicators            ON / user configurable
Last seen                    Limited
Location sharing             OFF
Contact discovery            OFF
Cloud transcription          OFF
Analytics content capture   OFF
AI processing                OFF
App lock                     User configurable
Biometric unlock             User configurable
Screenshot protection        Platform-dependent
```

---

# 140. User-Controlled Privacy

Users should have meaningful control over:

* notification privacy
* presence
* read receipts
* typing indicators
* device sessions
* device revocation
* account deletion
* permissions
* optional data processing

Controls should not falsely claim capabilities the platform cannot guarantee.

---

# 141. Privacy Documentation

The implementation should maintain:

```text
PRIVACY_MODEL.md
DATA_CLASSIFICATION.md
RETENTION_POLICY.md
CRYPTOGRAPHY_SPEC.md
THREAT_MODEL.md
INCIDENT_RESPONSE.md
```

These documents must remain synchronized with production behavior.

---

# 142. Privacy Testing

Privacy tests must include:

### Content tests

* plaintext never reaches API
* plaintext never reaches database
* plaintext never reaches object storage
* plaintext never reaches analytics

### Logging tests

* message text absent
* tokens absent
* private keys absent
* media keys absent

### Notification tests

* no plaintext message
* no private media
* no sensitive identifiers

### Device tests

* revoked device rejected
* new device requires proper authorization
* session revocation works

### Deletion tests

* account inaccessible after deletion
* content cleanup executes
* push tokens revoked
* sessions invalidated

---

# 143. Privacy Security Tests

Automated tests should verify:

```text
Database dump
    ↓
No plaintext messages

Object storage dump
    ↓
No plaintext media

Logs dump
    ↓
No private communication content

Push payload inspection
    ↓
No private message content

Redis dump
    ↓
No persistent private content
```

---

# 144. Privacy Penetration Testing

Security testing should include:

* API authorization testing
* IDOR testing
* WebSocket authorization testing
* notification inspection
* database exposure testing
* object-storage access testing
* device revocation testing
* session fixation testing
* invite token testing
* metadata leakage testing
* log leakage testing

---

# 145. Privacy Regression Testing

Every release should verify that new functionality has not introduced:

* plaintext server processing
* excessive logging
* new third-party data sharing
* new metadata collection
* insecure notification previews
* unauthorized device access

---

# 146. Privacy Incident Definition

A privacy incident includes:

* unauthorized plaintext exposure
* accidental message logging
* leaked credentials
* unauthorized database access
* incorrect recipient delivery
* media access-control failure
* notification content disclosure
* device/session authorization failure
* unintended third-party data sharing

---

# 147. Privacy Incident Response

The incident process should be:

```text
Detect
 ↓
Contain
 ↓
Revoke
 ↓
Investigate
 ↓
Assess affected data
 ↓
Remediate
 ↓
Verify
 ↓
Document
 ↓
Notify where required
```

---

# 148. Incident Containment

Depending on the incident:

* revoke sessions
* revoke devices
* rotate credentials
* disable affected endpoints
* disable affected features
* block compromised storage
* invalidate access URLs
* stop third-party integrations
* preserve security evidence

---

# 149. Privacy Breach Assessment

Assessment should identify:

```text
What data?
Whose data?
How many users?
Plaintext or ciphertext?
Which systems?
How long?
Who accessed it?
Is E2EE affected?
Are keys affected?
Is metadata exposed?
```

---

# 150. Cryptographic Incident

If cryptographic keys are compromised:

```text
Identify affected devices
        ↓
Revoke affected identities
        ↓
Generate new identities
        ↓
Re-establish trust
        ↓
Invalidate old sessions
        ↓
Notify affected users
```

Follow the detailed procedures in `CRYPTOGRAPHY_SPEC.md`.

---

# 151. Privacy Ownership

Every data category should have an owner.

Example:

| Data               | Owner                  |
| ------------------ | ---------------------- |
| Account data       | Identity service       |
| Device data        | Device service         |
| Message ciphertext | Messaging service      |
| Media ciphertext   | Media service          |
| Push tokens        | Notification service   |
| Security logs      | Security service       |
| Analytics          | Analytics owner        |
| Backups            | Infrastructure         |
| Deletion           | Platform/privacy owner |

---

# 152. Data Inventory

The project should maintain a machine-readable or documented inventory containing:

```text
Data type
Source
Purpose
Classification
Storage location
Encryption
Access roles
Retention
Deletion mechanism
Third parties
Owner
```

---

# 153. Privacy Review Checklist

Before production release:

```text
[ ] E2EE verified
[ ] Private keys endpoint-only
[ ] Plaintext absent from backend
[ ] Plaintext absent from logs
[ ] Plaintext absent from analytics
[ ] Notification payloads reviewed
[ ] Media encryption reviewed
[ ] Device revocation tested
[ ] Session revocation tested
[ ] Invite tokens reviewed
[ ] WebSocket authorization tested
[ ] Object-storage access tested
[ ] Database authorization tested
[ ] Backup privacy reviewed
[ ] Deletion tested
[ ] Third-party services reviewed
[ ] Permissions reviewed
[ ] Privacy defaults reviewed
[ ] Data inventory updated
[ ] Retention policy updated
[ ] Threat model updated
[ ] Incident procedures tested
```

---

# 154. Privacy Release Gate

A feature must not ship if it violates any of the following:

```text
Private content sent to server in plaintext
Private keys leave trusted endpoint
Sensitive content appears in logs
Sensitive content appears in analytics
Unnecessary third-party sharing occurs
Revoked device receives new private content
Unauthorized user can access private metadata
Deletion restores or exposes deleted content
Security downgrade occurs silently
```

---

# 155. Privacy Anti-Patterns

Never implement:

```text
Store plaintext messages for "debugging"
```

```text
Send message text to analytics
```

```text
Store private keys in localStorage
```

```text
Put tokens in URLs
```

```text
Send message previews through push notifications by default
```

```text
Allow admins to read conversations
```

```text
Use sequential user IDs as invite tokens
```

```text
Store media encryption keys beside media
```

```text
Use production user data in development
```

```text
Collect precise location without a product requirement
```

```text
Automatically send private conversations to AI
```

```text
Assume encrypted storage alone provides E2EE
```

---

# 156. Privacy Architecture Invariants

The following statements must remain true throughout development.

### Invariant 1

> Private communication content is encrypted before leaving the trusted endpoint.

### Invariant 2

> The backend is not a plaintext repository of private communication.

### Invariant 3

> Private cryptographic keys remain under endpoint control.

### Invariant 4

> Metadata is treated as sensitive even when content is encrypted.

### Invariant 5

> Data collection requires a defined purpose.

### Invariant 6

> Data retention requires a defined reason and owner.

### Invariant 7

> Administrative access does not imply access to private conversations.

### Invariant 8

> Device revocation prevents future access from that device.

### Invariant 9

> Privacy failures fail closed rather than falling back to plaintext.

### Invariant 10

> User-facing privacy claims must not exceed what the underlying platform and architecture can technically guarantee.

---

# 157. Privacy Architecture Summary

Quepii privacy should ultimately follow this model:

```text
                    QUEPII PRIVACY MODEL

                         User
                          │
                          ▼
                  ┌───────────────┐
                  │ Trusted       │
                  │ Endpoint      │
                  │               │
                  │ Plaintext     │
                  │ Private Keys  │
                  │ Biometrics    │
                  │ Local DB      │
                  └───────┬───────┘
                          │
                    E2EE Encryption
                          │
                          ▼
                  ┌───────────────┐
                  │ Secure        │
                  │ Transport     │
                  │ TLS / WSS     │
                  └───────┬───────┘
                          │
                          ▼
                  ┌───────────────┐
                  │ Quepii        │
                  │ Backend       │
                  │               │
                  │ Auth          │
                  │ Routing       │
                  │ Ciphertext    │
                  │ Minimal       │
                  │ Metadata      │
                  └───────┬───────┘
                          │
                          ▼
                  ┌───────────────┐
                  │ Storage       │
                  │               │
                  │ Ciphertext    │
                  │ Minimal       │
                  │ Metadata      │
                  └───────────────┘
```

The backend should be designed so that compromise of ordinary server-side infrastructure does not automatically compromise private communication content.

---

# 158. Final Privacy Principle

Quepii must follow this principle:

> **Collect the minimum, encrypt the sensitive, expose the minimum, retain only what is necessary, give users meaningful control, and never make privacy promises stronger than the technology can actually provide.**

The strongest version of Quepii privacy is therefore not simply:

```text
"We encrypt messages."
```

It is:

```text
User-controlled plaintext
        ↓
Endpoint-controlled keys
        ↓
End-to-end encryption
        ↓
Minimal server metadata
        ↓
Encrypted server storage
        ↓
Minimal logging
        ↓
Restricted administration
        ↓
Defined retention
        ↓
Reliable deletion
        ↓
Continuous privacy/security testing
```

That architecture makes privacy a property of the entire system rather than a single cryptographic feature.

---

# 159. Definition of Done

`PRIVACY_MODEL.md` is considered implemented when:

### Architecture

* [ ] Privacy boundaries are documented.
* [ ] Data inventory exists.
* [ ] Data classification exists.
* [ ] Retention rules exist.
* [ ] Third-party data flows are documented.

### E2EE

* [ ] Private content is encrypted before transmission.
* [ ] Private keys remain endpoint-only.
* [ ] Backend cannot decrypt normal private content.
* [ ] Media follows the same model.

### Metadata

* [ ] Metadata is minimized.
* [ ] Presence is restricted.
* [ ] Connection metadata is protected.
* [ ] Logs do not contain private content.

### Devices

* [ ] Device identities are separate.
* [ ] Device revocation works.
* [ ] Session revocation works.
* [ ] Push tokens are device-bound.

### Notifications

* [ ] Sensitive notification content is protected.
* [ ] Lock-screen privacy is configurable.
* [ ] Push payloads contain no unnecessary private content.

### Storage

* [ ] Database access is restricted.
* [ ] Object storage contains encrypted blobs.
* [ ] Redis contains no persistent private content.
* [ ] Backups follow defined privacy controls.

### Deletion

* [ ] Account deletion revokes access immediately.
* [ ] Content deletion is idempotent.
* [ ] Object storage cleanup works.
* [ ] Cache cleanup works.
* [ ] Backup retention is defined.

### Operations

* [ ] Administrator access is restricted.
* [ ] Audit logging exists.
* [ ] Break-glass procedures are defined if applicable.
* [ ] Production data is not used in development.
* [ ] Privacy incidents have a response process.

### Testing

* [ ] Privacy regression tests exist.
* [ ] API authorization tests exist.
* [ ] Log-leakage tests exist.
* [ ] Notification privacy tests exist.
* [ ] Device revocation tests exist.
* [ ] Deletion tests exist.
* [ ] Third-party data-flow review exists.

---

# 160. Relationship to Other Specifications

`PRIVACY_MODEL.md` should be implemented together with:

```text
PRODUCT_SPEC.md
        │
        ├── API_SPEC.md
        │
        ├── DEVICE_MODEL.md
        │
        ├── CRYPTOGRAPHY_SPEC.md
        │
        ├── DATABASE_SPEC.md
        │
        ├── DATA_CLASSIFICATION.md
        │
        └── THREAT_MODEL.md
```

The specifications must remain consistent.

If a new feature conflicts with this privacy model, the feature specification must explicitly document the privacy trade-off and receive security/privacy review before implementation.

---

## Final Principle

**Quepii should not attempt to become a trusted observer of a couple's private communication.**

The architecture should instead make Quepii a secure coordination and delivery system where:

```text
The user owns the plaintext.
The device owns the private keys.
The protocol protects the communication.
The server routes encrypted data.
The infrastructure stores encrypted data.
The system minimizes metadata.
The user controls privacy settings.
The platform limits administrative visibility.
Deletion and revocation are explicit.
Privacy failures fail closed.
```

This is the foundation of the Quepii privacy architecture.
