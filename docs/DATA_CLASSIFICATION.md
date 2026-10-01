# DATA_CLASSIFICATION.md

# Quepii Data Classification & Handling Specification

**Document Version:** 1.0
**Status:** Normative
**Product:** Quepii
**Platforms:** Android, iOS, Web
**Related Documents:**

* `PRODUCT_SPEC.md`
* `THREAT_MODEL.md`
* `CRYPTOGRAPHY_SPEC.md`
* `DATABASE_SPEC.md`
* `API_SPEC.md`
* `SECURITY_SPEC.md`

---

# 1. Purpose

This document defines how Quepii classifies, stores, processes, transmits, retains, protects, and deletes data.

Quepii is a privacy-first 1-to-1 communication platform. Its architecture must distinguish between:

1. **Private communication content**
2. **Cryptographic secrets**
3. **Account and identity data**
4. **Relationship/connection data**
5. **Operational metadata**
6. **Security and audit data**
7. **Temporary/ephemeral data**
8. **Public or non-sensitive application data**

The classification determines:

* required encryption
* access control
* storage location
* retention
* logging restrictions
* analytics restrictions
* backup behavior
* deletion requirements
* incident response requirements

---

# 2. Core Data Principle

Quepii follows the principle:

> **Collect the minimum data necessary, keep private content encrypted at the endpoints, minimize server-visible metadata, restrict access by default, and delete data when its purpose expires.**

The server MUST NOT become a general-purpose repository of readable private communication.

---

# 3. Data Classification Levels

Quepii uses six primary classifications.

| Classification | Name                 | Description                                                                                  |
| -------------- | -------------------- | -------------------------------------------------------------------------------------------- |
| C0             | Public               | Information intended to be publicly available                                                |
| C1             | Internal             | Non-public operational information with limited sensitivity                                  |
| C2             | Confidential         | Account/business/operational information requiring access control                            |
| C3             | Private              | User information and private application data                                                |
| C4             | Highly Private       | Private communication and sensitive personal information                                     |
| C5             | Cryptographic Secret | Data capable of directly enabling authentication, decryption, or cryptographic impersonation |

---

# 4. Classification Rules

## C0 — Public

Data that can safely be disclosed publicly.

Examples:

* public app version
* public documentation
* public support pages
* public sticker-pack metadata
* public branding
* public website content

Protection:

```text
Integrity: Required
Confidentiality: Not required
Availability: Required
```

---

# 5. C1 — Internal

Non-public information that does not directly expose private user content.

Examples:

* internal feature flags
* non-sensitive system configuration
* deployment environment names
* non-secret service identifiers
* aggregate system metrics
* anonymized usage statistics

Protection:

```text
Integrity: Required
Confidentiality: Required
Availability: Required
```

---

# 6. C2 — Confidential

Information that could cause operational, privacy, or security impact if exposed.

Examples:

* account metadata
* support records
* internal identifiers
* operational logs
* non-public configuration
* aggregated analytics
* service health information
* security event metadata

Protection:

```text
Encryption at rest: Required
Access control: Required
Auditability: Required
```

---

# 7. C3 — Private

Personal or user-associated information that should not be publicly exposed.

Examples:

* email address
* phone number
* profile information
* device information
* user preferences
* connection state
* push-token metadata
* account settings
* private application configuration

Protection:

```text
Encryption at rest: Required
Access control: Strict
Logging: Minimized
Analytics: Restricted
Retention: Purpose-based
```

---

# 8. C4 — Highly Private

Information representing private interpersonal communication or potentially sensitive personal information.

Examples:

* message plaintext
* message attachments
* images
* videos
* voice notes
* private audio
* private documents
* snaps
* private stickers
* private shared links
* call content
* conversation history
* decrypted media
* locally decrypted content

Protection:

```text
E2EE: Mandatory
Server plaintext storage: Prohibited
Logging: Prohibited
Analytics: Prohibited
Third-party access: Prohibited unless explicitly designed and disclosed
```

---

# 9. C5 — Cryptographic Secret

The highest sensitivity classification.

Examples:

* identity private keys
* session keys
* message keys
* media encryption keys
* backup encryption keys
* recovery secrets
* private signing keys
* authentication secrets
* secure storage keys
* device-bound cryptographic material

Protection:

```text
Endpoint-only: Required where applicable
Server plaintext storage: Prohibited
Logging: Prohibited
Analytics: Prohibited
Plaintext backup: Prohibited
Exposure: Security incident
```

---

# 10. Classification Hierarchy

The hierarchy is:

```text
C0
 │
 ▼
C1
 │
 ▼
C2
 │
 ▼
C3
 │
 ▼
C4
 │
 ▼
C5
```

Higher classification means stronger protection requirements.

However, **classification is not a substitute for threat modeling**.

A C2 operational record can still be security-critical.

---

# 11. Data Categories

Quepii data is divided into the following major domains:

```text
01. Account Data
02. Identity Data
03. Connection Data
04. Cryptographic Data
05. Message Data
06. Media Data
07. Voice Data
08. Snap Data
09. Call Data
10. Notification Data
11. Device Data
12. Presence Data
13. Social Link Data
14. Analytics Data
15. Security Data
16. Audit Data
17. Support Data
18. Temporary Data
19. Infrastructure Data
20. Backup Data
```

---

# 12. Account Data

Account data identifies and manages a Quepii account.

Examples:

```text
user_id
email
phone_number
username
display_name
profile_photo
account_status
created_at
updated_at
```

Classification:

| Field              | Classification |
| ------------------ | -------------- |
| User ID            | C3             |
| Email              | C3             |
| Phone number       | C3             |
| Username           | C3             |
| Display name       | C3             |
| Profile photo      | C3             |
| Account status     | C2/C3          |
| Account timestamps | C2/C3          |

---

# 13. Identity Data

Identity data is information describing the cryptographic identity of a device.

Examples:

```text
device_id
identity_public_key
signed_pre_key
one_time_pre_key_public_key
key version
verification status
```

Classification:

| Data                    | Classification |
| ----------------------- | -------------- |
| Device ID               | C3             |
| Identity public key     | C3             |
| Signed public pre-key   | C3             |
| One-time public pre-key | C3             |
| Private identity key    | C5             |
| Private pre-key         | C5             |
| Verification state      | C3/C4          |

Public cryptographic keys are not secrets, but they are security-sensitive and MUST be integrity-protected.

---

# 14. Connection Data

Connection data describes the relationship between the two Quepii users.

Examples:

```text
connection_id
user_a_id
user_b_id
connection_status
created_at
connected_at
disconnected_at
connection_token status
```

Classification:

```text
C3
```

Connection data can reveal that two individuals are communicating.

Therefore it MUST NOT be treated as harmless metadata.

---

# 15. Connection Tokens

Temporary invitation/connection tokens are security credentials.

Examples:

```text
QR redemption token
connection link token
invitation secret
```

Classification:

```text
C5
```

Requirements:

* high entropy
* short lifetime
* single-use
* rate limited
* never logged in plaintext
* never reused
* invalidated after successful redemption

---

# 16. Message Data

Message data is divided into:

### 16.1 Plaintext Message

Example:

```text
"I'll call you tonight."
```

Classification:

```text
C4
```

The plaintext MUST exist only on trusted endpoints during normal operation.

---

### 16.2 Message Ciphertext

Example:

```text
encrypted_payload
```

Classification:

```text
C4
```

Although ciphertext is not directly readable, it remains highly sensitive because it represents private communication.

---

### 16.3 Message Cryptographic Material

Examples:

```text
message_key
ratchet_key
chain_key
session_key
```

Classification:

```text
C5
```

---

# 17. Message Metadata

Potential metadata:

```text
message_id
conversation_id
sender_device_id
recipient_device_id
created_at
delivered_at
read_at
message_type
message_size
sequence metadata
```

Classification:

```text
C3/C4
```

Message metadata may reveal communication patterns.

It MUST therefore be minimized.

---

# 18. Message Content Must Not Be Logged

Forbidden:

```text
logger.info(message.text)
```

Forbidden:

```text
console.log(decryptedMessage)
```

Forbidden:

```text
analytics.track("message", {
    content: plaintext
})
```

Forbidden:

```text
crashReport.addMetadata("message", plaintext)
```

---

# 19. Media Data

Media includes:

* images
* videos
* GIFs
* documents
* files
* audio
* voice notes
* attachments

Classification:

```text
C4
```

Media MUST be encrypted before server upload.

---

# 20. Media Encryption Keys

Each private media object SHOULD have an independent encryption key.

Classification:

```text
C5
```

Media keys MUST NOT be:

* logged
* stored in plaintext on backend systems
* embedded in object-storage URLs
* included in analytics
* returned through unauthenticated APIs

---

# 21. Object Storage

Object storage SHOULD contain:

```text
encrypted_media_blob
```

and NOT:

```text
plaintext_image
plaintext_video
plaintext_voice_note
```

Object storage metadata MUST also be minimized.

---

# 22. Voice Notes

Voice notes contain private conversation content.

Classification:

```text
C4
```

Audio encryption keys:

```text
C5
```

The raw microphone recording MUST NOT be sent to the server before encryption.

---

# 23. Snap Data

Snap content:

```text
C4
```

Snap encryption key:

```text
C5
```

Expiration metadata:

```text
C3/C4
```

Snap expiration MUST NOT be represented as a guarantee of physical destruction of every possible copy.

---

# 24. Call Data

Call content includes:

* audio
* video
* screen-sharing content if implemented

Classification:

```text
C4
```

Call cryptographic material:

```text
C5
```

Call metadata may include:

```text
call_id
participants
start_time
end_time
duration
call status
network metadata
```

Classification:

```text
C3/C4
```

---

# 25. WebRTC Data

WebRTC may generate:

* ICE candidates
* network addresses
* connection statistics
* session information
* SDP
* transport identifiers

Classification:

```text
C2/C3
```

Some network information can reveal approximate location or network identity.

Retention MUST therefore be minimized.

---

# 26. Push Notification Data

Push tokens:

```text
C3
```

Notification content:

```text
C3/C4
```

Sensitive message plaintext:

```text
Prohibited
```

Preferred push payload:

```json
{
  "type": "new_message",
  "conversation_id": "...",
  "message_id": "..."
}
```

---

# 27. Device Data

Examples:

```text
device_id
platform
OS version
app version
model
locale
timezone
push token
security state
last_seen
```

Classification:

```text
C2/C3
```

The application SHOULD avoid collecting unnecessary device fingerprints.

---

# 28. Device Fingerprinting

Quepii SHOULD NOT create invasive persistent fingerprints.

Avoid collecting unnecessary combinations such as:

```text
GPU
CPU
screen resolution
browser fingerprint
installed fonts
battery characteristics
network fingerprint
```

unless there is a documented security requirement.

---

# 29. Presence Data

Presence includes:

```text
online
offline
last_seen
typing
recording
calling
```

Classification:

```text
C3/C4
```

Presence data can reveal behavioral patterns and therefore requires controlled retention.

---

# 30. Typing Indicators

Typing indicators are ephemeral data.

Classification:

```text
C3
```

They SHOULD:

* remain in memory/ephemeral systems
* not be permanently stored
* expire quickly
* not be included in analytics

---

# 31. Recording Indicators

Examples:

```text
recording voice note
recording video
camera active
microphone active
```

Classification:

```text
C3
```

These states SHOULD be ephemeral.

---

# 32. Social Media Links

A private link shared inside a conversation is:

```text
C4
```

Examples:

```text
Instagram URL
Threads URL
X/Twitter URL
TikTok URL
YouTube URL
```

The URL itself may reveal:

* interests
* private content
* identity
* relationships
* tracking parameters

Therefore it MUST be protected as conversation content.

---

# 33. Link Preview Data

Preview information may include:

```text
title
description
thumbnail
URL
domain
author
```

If derived from a private message:

```text
C4
```

Preview generation SHOULD happen locally where practical.

---

# 34. Profile Data

Profile information includes:

```text
display name
profile photo
bio
status
```

Classification:

```text
C3
```

The product MUST clearly distinguish:

```text
profile data
```

from:

```text
private conversation content
```

---

# 35. User Preferences

Examples:

```text
theme
notification preferences
privacy settings
app-lock settings
language
call settings
media settings
```

Classification:

```text
C2/C3
```

Security-sensitive preferences such as app-lock state MUST receive stronger protection.

---

# 36. Biometric Data

Quepii MUST NOT collect or store raw biometric data.

The application should rely on:

```text
Android BiometricPrompt
iOS LocalAuthentication
```

The platform handles biometric matching.

Quepii receives an authentication result, not the user's fingerprint/face template.

Classification:

```text
C5-equivalent security sensitivity
```

but:

> **Raw biometric data MUST NOT be collected by Quepii.**

---

# 37. Authentication Data

Examples:

```text
password verifier
OAuth credentials
access tokens
refresh tokens
session tokens
WebAuthn credentials
authentication challenges
```

Classification:

```text
C5
```

Authentication secrets MUST NOT be logged.

---

# 38. Access Tokens

Access tokens are security credentials.

Classification:

```text
C5
```

Requirements:

* short lifetime where appropriate
* secure storage
* rotation
* revocation
* no logging
* no analytics
* HTTPS only

---

# 39. Refresh Tokens

Refresh tokens are highly sensitive.

Classification:

```text
C5
```

They MUST be protected against:

* XSS
* logging
* accidental serialization
* URL exposure
* analytics collection

---

# 40. WebAuthn Data

WebAuthn credential identifiers and public keys are security-sensitive.

Classification:

```text
C3/C5
```

Private WebAuthn credential material remains under the authenticator/browser security model.

Quepii MUST NOT attempt to extract private authenticator keys.

---

# 41. Cryptographic Private Keys

Examples:

```text
identity_private_key
signed_pre_key_private
one_time_pre_key_private
session keys
message keys
media keys
backup keys
```

Classification:

```text
C5
```

Server-side storage:

```text
PROHIBITED
```

unless the material is itself protected under a separately designed user-controlled encryption system.

---

# 42. Public Keys

Examples:

```text
identity_public_key
signed_pre_key
one_time_pre_key_public
```

Classification:

```text
C3
```

They are not secret, but integrity and authenticity are critical.

---

# 43. Session State

Session state can contain sensitive cryptographic material.

Examples:

```text
root key
chain key
message counters
ratchet state
skipped message keys
```

Classification:

```text
C5
```

Session state MUST remain endpoint-controlled.

---

# 44. Recovery Data

Examples:

```text
recovery key
backup encryption secret
account recovery secret
device recovery material
```

Classification:

```text
C5
```

Recovery secrets MUST NOT be logged or stored in plaintext on Quepii servers.

---

# 45. Audit Data

Audit data includes:

```text
device_added
device_revoked
identity_changed
login
logout
session_created
security_setting_changed
```

Classification:

```text
C2/C3
```

Audit data SHOULD contain enough information to investigate security events without containing private communication content.

---

# 46. Security Logs

Security logs MAY include:

```text
event_type
timestamp
user_id
device_id
request_id
IP address
result
reason_code
```

Classification:

```text
C2/C3
```

Security logs MUST NOT include:

```text
message plaintext
media plaintext
private keys
message keys
session keys
passwords
access tokens
refresh tokens
```

---

# 47. IP Addresses

IP addresses are operational and privacy-sensitive.

Classification:

```text
C3
```

They SHOULD be:

* collected only when necessary
* protected
* access-controlled
* retained for the minimum operational/security period

---

# 48. Approximate Location

Quepii SHOULD NOT collect precise GPS location unless a future product feature explicitly requires it.

If location-related information is indirectly derived from network information, it SHOULD be treated as sensitive.

Classification:

```text
C3/C4
```

---

# 49. Contacts

Quepii SHOULD avoid unnecessary access to the user's address book.

If contact discovery is ever implemented:

* access must be explicit
* purpose must be documented
* data must be minimized
* retention must be limited
* hashing alone MUST NOT be assumed to make contact data anonymous

Contact information is:

```text
C3
```

or higher depending on content.

---

# 50. Camera Data

Camera frames are:

```text
C4
```

when they contain private user content.

Raw camera frames SHOULD remain on-device until they are explicitly captured and encrypted.

---

# 51. Microphone Data

Raw microphone audio is:

```text
C4
```

and MUST remain local until encrypted transmission/storage is intentionally initiated.

---

# 52. Screen Capture Data

Screen captures can contain arbitrary private information.

Classification:

```text
C4
```

Screen captures MUST NOT be uploaded or processed without explicit user action.

---

# 53. Clipboard Data

Quepii SHOULD NOT automatically read arbitrary clipboard contents.

If clipboard access is required:

```text
C3/C4
```

depending on content.

Clipboard data SHOULD be processed transiently.

---

# 54. Crash Data

Crash reports may accidentally contain sensitive information.

Classification:

```text
C2/C3
```

Crash reporting systems MUST be configured to exclude:

* message plaintext
* media
* cryptographic secrets
* authentication credentials
* session state

---

# 55. Performance Data

Examples:

```text
latency
CPU usage
memory usage
network timing
render time
battery usage
```

Classification:

```text
C1/C2
```

Performance telemetry SHOULD be aggregated and stripped of user-identifying information where possible.

---

# 56. Product Analytics

Allowed examples:

```text
screen_opened
feature_enabled
call_started
call_ended
message_sent
```

These events MUST NOT contain:

```text
message content
media content
private URLs
private conversation text
cryptographic keys
```

---

# 57. Analytics Event Design

Bad:

```json
{
  "event": "message_sent",
  "message": "I miss you"
}
```

Good:

```json
{
  "event": "message_sent",
  "message_type": "text"
}
```

Better where analytics does not require the event:

```text
Do not collect it.
```

---

# 58. Operational Metadata

Examples:

```text
request_id
trace_id
API latency
HTTP status
service name
deployment version
```

Classification:

```text
C1/C2
```

Metadata MUST NOT be combined in ways that unnecessarily expose user identity or communication patterns.

---

# 59. Network Metadata

Potentially collected:

```text
IP
port
connection time
transport type
packet size
network type
```

Classification:

```text
C2/C3
```

Retention SHOULD be limited.

---

# 60. Database Data Classification

The database should conceptually contain:

```text
Account Data             C3
Connection Data          C3
Public Key Data          C3
Encrypted Message Data   C4
Message Metadata         C3/C4
Encrypted Media Metadata C3/C4
Security Events          C2/C3
Operational Data         C1/C2
Private Keys             C5 → PROHIBITED
Plaintext Messages       C4 → PROHIBITED
```

---

# 61. Redis Data Classification

Redis MAY contain:

```text
presence              C3
typing state          C3
rate limits           C1/C2
temporary sessions    C2/C3
call coordination    C3
temporary delivery    C3
```

Redis MUST NOT contain:

```text
plaintext messages
private media
private keys
session secrets
message keys
```

---

# 62. Object Storage Classification

Object storage for private user content contains:

```text
encrypted media
encrypted attachments
encrypted voice notes
encrypted snaps
```

Classification:

```text
C4
```

Even though encrypted, the data remains private.

---

# 63. Backup Data Classification

Backups inherit the highest classification of the data they contain.

Example:

```text
Encrypted message database backup → C4
Encrypted media backup → C4
Private key backup → C5
```

Backups MUST receive protection equivalent to the original data.

---

# 64. Backup Restrictions

The following MUST NOT be included in ordinary infrastructure backups:

```text
plaintext message content
plaintext media
private identity keys
session keys
media keys
```

unless explicitly designed as an encrypted user-controlled backup system.

---

# 65. Third-Party Service Data

Every third-party provider MUST be classified.

Examples:

```text
FCM
APNs
TURN provider
analytics provider
crash reporting provider
object storage provider
email provider
SMS provider
```

Each integration MUST document:

```text
data shared
purpose
classification
retention
region
access controls
encryption
deletion behavior
```

---

# 66. Third-Party Data Minimization

Third-party services MUST receive the minimum information required.

For example:

```text
Push Provider
```

should receive:

```text
device push token
minimal notification payload
```

and not:

```text
message plaintext
media
conversation history
```

---

# 67. Data Flow Classification

General message flow:

```text
                  C4
Plaintext Message
       │
       │ local
       ▼
    E2EE Encrypt
       │
       ▼
                  C4
Ciphertext
       │
       ▼
TLS
       │
       ▼
Backend
       │
       ▼
Database/Object Storage
       │
       ▼
Ciphertext
       │
       ▼
Recipient Device
       │
       ▼
E2EE Decrypt
       │
       ▼
                  C4
Plaintext Message
```

The backend MUST never need to transition C4 ciphertext into C4 plaintext.

---

# 68. Cryptographic Data Flow

```text
C5 Private Key
      │
      ▼
Local Crypto Operation
      │
      ▼
C4 Plaintext
      │
      ▼
Encryption
      │
      ▼
C4 Ciphertext
      │
      ▼
Server
```

C5 material MUST remain inside the trusted cryptographic boundary.

---

# 69. Data Location Matrix

| Data               | Client | Backend |       DB |     Redis | Object Storage |           Push |
| ------------------ | -----: | ------: | -------: | --------: | -------------: | -------------: |
| Account data       |      ✓ |       ✓ |        ✓ |  Optional |              - |              - |
| Public keys        |      ✓ |       ✓ |        ✓ |         - |              - |              - |
| Private keys       |      ✓ |  **NO** |   **NO** |    **NO** |         **NO** |         **NO** |
| Plaintext messages |      ✓ |  **NO** |   **NO** |    **NO** |         **NO** |         **NO** |
| Message ciphertext |      ✓ |       ✓ |        ✓ | Temporary |              - | Reference only |
| Media plaintext    |      ✓ |  **NO** |   **NO** |    **NO** |         **NO** |         **NO** |
| Media ciphertext   |      ✓ |       ✓ | Metadata |         - |              ✓ |              - |
| Media keys         |      ✓ |  **NO** |   **NO** |    **NO** |         **NO** |         **NO** |
| Presence           |      ✓ |       ✓ | Optional |         ✓ |              - |              - |
| Push token         |      ✓ |       ✓ |        ✓ |  Optional |              - |              ✓ |
| Security events    |      ✓ |       ✓ |        ✓ |         - |              - |              - |

---

# 70. Access Control Matrix

| Data                 |      User A |      User B | Backend Service |    Support | Analytics |
| -------------------- | ----------: | ----------: | --------------: | ---------: | --------: |
| Own account data     |           ✓ |           - |         Limited |    Limited |        No |
| Partner account data |     Limited |           ✓ |         Limited |    Limited |        No |
| Plaintext messages   |           ✓ |           ✓ |          **NO** |     **NO** |    **NO** |
| Message ciphertext   |         Own |         Own |               ✓ |     **NO** |    **NO** |
| Media plaintext      |           ✓ |           ✓ |          **NO** |     **NO** |    **NO** |
| Media ciphertext     |         Own |         Own |               ✓ |     **NO** |    **NO** |
| Private keys         | Device only | Device only |          **NO** |     **NO** |    **NO** |
| Security logs        |     Limited |     Limited |               ✓ | Authorized |        No |
| Aggregated analytics |     Limited |     Limited |               ✓ |    Limited |         ✓ |

---

# 71. Server Access Principle

Backend personnel MUST NOT have routine access to private conversation plaintext.

Support tools MUST NOT include:

```text
View Message Plaintext
View Private Media
View Voice Notes
View Snap Content
```

unless a separately approved architecture explicitly changes the privacy model.

---

# 72. Administrative Access

Administrators may access only the minimum information necessary.

Administrative interfaces SHOULD expose:

```text
user_id
account status
device status
connection status
security events
technical metadata
```

rather than private conversation content.

---

# 73. Break-Glass Access

If emergency access is introduced:

1. Access MUST require explicit authorization.
2. Access MUST be logged.
3. Access MUST be time-limited.
4. Access MUST be purpose-bound.
5. Access MUST be reviewed.
6. Private content MUST remain inaccessible under the normal E2EE model.

---

# 74. Data Retention Principles

Retention MUST be:

```text
Purpose-based
Minimal
Documented
Reviewable
Automatically enforced where possible
```

Do not retain data simply because storage is inexpensive.

---

# 75. Recommended Retention Categories

## Persistent

May be retained while the account exists:

* account information
* cryptographic public keys
* active connection state
* encrypted conversation history where product functionality requires it

---

## Temporary

Should expire automatically:

* QR invitation tokens
* typing indicators
* temporary upload sessions
* ephemeral call signaling
* temporary authentication challenges
* one-time tokens
* temporary caches

---

## Security Retention

Security/audit events may require longer retention than ordinary operational data.

Retention must be documented separately.

---

# 76. Suggested Retention Table

| Data                     | Suggested Retention                  |
| ------------------------ | ------------------------------------ |
| Account                  | Until deletion                       |
| Public device key        | While device active                  |
| Revoked device metadata  | Security-policy dependent            |
| Messages                 | Until user deletion / product policy |
| Expired snaps            | Delete promptly                      |
| Media                    | Until associated content deletion    |
| Typing state             | Seconds                              |
| Presence                 | Ephemeral/minimal                    |
| Connection token         | Minutes/hours                        |
| Authentication challenge | Minutes                              |
| Access token             | Short-lived                          |
| Refresh token            | Until rotation/revocation            |
| Security audit logs      | Defined security retention           |
| Debug logs               | Short retention                      |
| Crash reports            | Limited retention                    |

Exact legal/operational retention periods must be finalized separately.

---

# 77. Deletion

Deletion SHOULD occur at all relevant layers:

```text
Client
Backend database
Object storage
Cache
Redis
Search indexes
Notification queues
Temporary files
Backups according to backup lifecycle
```

---

# 78. Cryptographic Deletion

For encrypted data, deletion may involve:

```text
ciphertext deletion
+
key retirement/deletion
```

However, Quepii MUST NOT claim cryptographic erasure unless the architecture actually guarantees it.

---

# 79. Expired Data

Expired data MUST NOT remain indefinitely in:

* primary database
* object storage
* Redis
* caches
* queues
* temporary storage

Automated cleanup jobs MUST exist.

---

# 80. Cache Classification

Caches inherit the classification of the underlying data.

A plaintext message accidentally placed in a cache remains:

```text
C4
```

and is therefore subject to all C4 handling requirements.

The preferred approach is to cache ciphertext or non-sensitive metadata.

---

# 81. Search Indexes

Server-side search indexes MUST NOT contain plaintext private message content under strict E2EE.

Client-side indexes may contain:

```text
decrypted message search index
```

Classification:

```text
C4
```

---

# 82. Queue Data

Message queues MUST transport ciphertext rather than plaintext.

Correct:

```text
Queue
 ↓
encrypted message envelope
```

Incorrect:

```text
Queue
 ↓
plaintext message
```

Queue payloads inherit the classification of their contents.

---

# 83. Error Messages

Error messages MUST NOT expose:

* plaintext content
* private keys
* authentication secrets
* internal security state
* sensitive identifiers unnecessarily

Bad:

```text
"Failed to decrypt message using key ABC123..."
```

Good:

```text
"Unable to decrypt message."
```

---

# 84. URLs and Query Parameters

Sensitive data MUST NOT be placed in URLs.

Avoid:

```text
/download?mediaKey=...
```

Avoid:

```text
/connect?privateKey=...
```

URLs can appear in:

* browser history
* proxy logs
* server logs
* analytics
* referrer headers

---

# 85. Object Storage URLs

Private media URLs MUST NOT expose decryption keys.

Bad:

```text
https://storage/.../file?key=<media-key>
```

Better:

```text
authenticated object access
+
encrypted media
+
E2EE-delivered media key
```

---

# 86. QR Code Data

QR codes may contain:

```text
temporary connection secret
```

Classification:

```text
C5
```

Screenshots of QR codes must be treated as potentially sensitive.

---

# 87. QR Security

QR tokens MUST:

* expire
* be single-use
* be invalidated after connection
* be protected against replay
* not contain private keys
* not contain permanent credentials

---

# 88. Exported Data

If Quepii supports chat export:

The export file MUST be treated as:

```text
C4
```

It may contain large amounts of private communication.

Exports SHOULD be:

* explicitly initiated
* clearly warned
* protected where possible
* excluded from analytics
* automatically deleted from temporary server storage

---

# 89. User-Initiated Sharing

When a user shares content outside Quepii:

```text
Quepii protection boundary ends
```

The UI SHOULD clearly communicate when content is being exported or shared externally.

---

# 90. Screenshots and Screen Recording

The app cannot guarantee that users cannot capture content.

Therefore:

```text
C4 content
```

remains private only within the technical protection boundary.

Product documentation MUST avoid claiming absolute screenshot prevention.

---

# 91. Data Classification in Development

Development environments MUST NOT use real private production conversation data.

Use:

```text
synthetic data
generated fixtures
redacted samples
test accounts
```

---

# 92. Test Data

Test message:

```text
"Hello test message"
```

may be C4 by content classification even if synthetic.

Sensitive-looking test fixtures SHOULD still avoid resembling real secrets.

---

# 93. Production Data Access in Development

Developers MUST NOT copy production:

* messages
* media
* private keys
* tokens
* user databases

into development environments.

---

# 94. Staging Data

Staging environments MUST use synthetic or sanitized data.

Production credentials MUST NOT be reused in staging.

---

# 95. Environment Separation

At minimum:

```text
Development
Staging
Production
```

must have separate:

* credentials
* encryption keys
* databases
* object-storage buckets
* push credentials
* authentication configuration
* monitoring environments

---

# 96. Environment Classification

| Environment | Data Policy         |
| ----------- | ------------------- |
| Development | Synthetic only      |
| Testing     | Synthetic only      |
| Staging     | Synthetic/sanitized |
| Production  | Real data           |

---

# 97. Secrets Management

Secrets MUST be stored in a dedicated secret-management system where appropriate.

Examples:

```text
database passwords
API secrets
TLS private keys
push provider secrets
TURN credentials
service credentials
```

These are:

```text
C5
```

---

# 98. Source Code Restrictions

The following MUST NOT appear in source code:

```text
private keys
API secrets
database passwords
production tokens
media encryption keys
recovery secrets
```

---

# 99. Git Restrictions

Sensitive files MUST NOT be committed to Git.

Examples:

```text
.env
production credentials
private keys
service-account secrets
database dumps
real user exports
```

Repository secret scanning MUST be enabled.

---

# 100. CI/CD Data

CI/CD systems may process:

```text
build artifacts
test results
dependency reports
deployment metadata
```

Classification:

```text
C1/C2
```

unless secrets or production data are accidentally included.

---

# 101. Build Secrets

CI/CD secrets are:

```text
C5
```

and MUST be:

* stored in a secret manager
* masked
* rotated
* unavailable to untrusted pull requests
* excluded from logs

---

# 102. Container Images

Container images MUST NOT contain:

* private keys
* passwords
* production credentials
* plaintext user data
* development secrets

---

# 103. Logging Classification

Every log field SHOULD have an explicit classification.

Example:

```json
{
  "request_id": "C1",
  "user_id": "C3",
  "device_id": "C3",
  "message_id": "C3",
  "message_content": "FORBIDDEN",
  "private_key": "FORBIDDEN"
}
```

---

# 104. Observability

Metrics SHOULD prefer:

```text
counts
latencies
error codes
aggregate states
```

over:

```text
raw user content
```

---

# 105. Tracing

Distributed traces MUST NOT capture:

* Authorization headers
* cookies
* plaintext message bodies
* media
* cryptographic secrets

Sensitive request fields MUST be explicitly excluded.

---

# 106. Debug Mode

Production builds MUST NOT enable verbose cryptographic debugging.

Examples:

```text
key dumps
session state dumps
plaintext message logs
decrypted media paths
```

are prohibited.

---

# 107. Support Tickets

Users may voluntarily submit screenshots or message content to support.

Submitted content becomes:

```text
C4
```

and MUST be handled under restricted support-access rules.

---

# 108. Customer Support Tools

Support interfaces SHOULD show:

```text
account status
device status
connection status
technical errors
security events
```

rather than private conversation content.

---

# 109. Security Incident Data

Security incident information may include:

```text
user_id
device_id
IP address
timestamps
security event
request IDs
attack indicators
```

Classification:

```text
C2/C3
```

If incident evidence includes user content, it becomes C4.

---

# 110. Legal / Compliance Requests

Requests for user data MUST follow the applicable legal and privacy process.

The classification system does not itself determine whether disclosure is legally required or permitted.

Because Quepii uses E2EE:

```text
server-accessible data
```

and:

```text
endpoint-only data
```

are fundamentally different categories.

---

# 111. Data Residency

Infrastructure deployment MUST document:

* database region
* object-storage region
* backup region
* logging region
* third-party provider region
* TURN infrastructure region
* push infrastructure

Data residency requirements should be evaluated separately for applicable jurisdictions.

---

# 112. Cross-Border Data Transfer

If a service provider processes Quepii data in another jurisdiction, the integration MUST document:

```text
provider
data categories
purpose
classification
region
retention
security controls
```

---

# 113. Data Minimization

For every new field, ask:

```text
1. Why do we need it?
2. Is it required?
3. Can it be derived?
4. Can it be ephemeral?
5. Can it remain client-side?
6. Can we avoid collecting it?
7. What happens if it leaks?
8. How long must it exist?
```

---

# 114. New Data Field Review

Every new database/API field MUST include:

```text
field_name
purpose
classification
source
destination
retention
encryption requirement
access roles
deletion behavior
logging policy
analytics policy
```

---

# 115. API Data Classification

Every API request and response SHOULD document its data classification.

Example:

```text
POST /messages
Request:
C4 ciphertext + C3 metadata

Response:
C3 delivery metadata
```

The API MUST NOT accept plaintext private message content if the endpoint is intended for E2EE message transport.

---

# 116. API Request Logging

API gateways MUST NOT log request bodies for E2EE endpoints if those bodies could contain sensitive ciphertext metadata or secrets.

At minimum, redact:

```text
Authorization
refresh_token
connection_token
crypto material
```

---

# 117. WebSocket Data Classification

WebSocket payloads SHOULD contain:

```text
encrypted message envelopes
event metadata
delivery acknowledgements
presence events
```

Plaintext private content MUST NOT be transmitted through the WebSocket layer.

---

# 118. Presence Privacy

Presence should be treated as user-controlled information.

Users SHOULD have configurable options such as:

```text
online visibility
last-seen visibility
typing visibility
recording visibility
```

The exact product behavior is defined in `PRODUCT_SPEC.md`.

---

# 119. Relationship Metadata

The fact that:

```text
User A ↔ User B
```

is itself private.

Classification:

```text
C3
```

The backend SHOULD minimize exposure of connection relationships outside authorized services.

---

# 120. Data Classification and Threat Model

The classification must map to the threat model.

Example:

```text
C5 Private Key
     ↓
Threat:
Key theft
     ↓
Impact:
Complete cryptographic compromise
     ↓
Controls:
Secure storage
No server upload
Memory minimization
Device protection
```

---

# 121. Classification-Based Security Controls

| Classification | Minimum Controls                                       |
| -------------- | ------------------------------------------------------ |
| C0             | Integrity                                              |
| C1             | Access control                                         |
| C2             | Access control + encryption                            |
| C3             | Encryption + strict access + minimization              |
| C4             | E2EE + strict access + no plaintext server storage     |
| C5             | Endpoint-only protection + secure storage + no logging |

---

# 122. Data Handling Rules

## C0

May be public.

## C1

May be used internally.

## C2

Must be access-controlled and protected at rest.

## C3

Must be privacy-protected and minimized.

## C4

Must be E2EE-protected and must not be exposed to backend personnel.

## C5

Must remain under strict cryptographic control and must never be logged.

---

# 123. Prohibited Data Collection

Unless a future feature explicitly requires and is separately approved, Quepii MUST NOT collect:

* raw biometric data
* continuous GPS location
* microphone recordings without user action
* camera frames without user action
* arbitrary clipboard contents
* contact books without explicit feature requirement
* message plaintext on servers
* private keys
* unnecessary device fingerprint data
* unnecessary browsing history
* unrelated application data

---

# 124. Privacy by Default

Default configuration SHOULD favor:

```text
minimum collection
minimum retention
maximum local processing
encrypted communication
private notifications
restricted analytics
```

---

# 125. Data Classification During Development Lifecycle

```text
Design
  ↓
Classify
  ↓
Threat Model
  ↓
Define Storage
  ↓
Define Retention
  ↓
Implement Controls
  ↓
Test
  ↓
Audit
  ↓
Production
```

Classification MUST occur before implementation rather than after deployment.

---

# 126. Feature Data Review

Every new feature must answer:

### What data does it create?

### What classification does that data have?

### Where is it stored?

### Who can access it?

### Is it encrypted?

### How long is it retained?

### Is it logged?

### Is it included in analytics?

### Can the feature work without collecting it?

---

# 127. Example Feature Review — Voice Note

```text
Feature:
Voice Note

Raw microphone data:
C4

Encrypted voice note:
C4

Voice encryption key:
C5

Message metadata:
C3/C4

Object-storage blob:
C4

Analytics:
Only non-content metadata

Server plaintext:
PROHIBITED
```

---

# 128. Example Feature Review — QR Connection

```text
QR image:
C5-equivalent temporary credential

QR token:
C5

User IDs:
C3

Connection relationship:
C3

Private keys:
C5

Retention:
Single-use / short-lived
```

---

# 129. Example Feature Review — App Lock

```text
Biometric template:
Not collected

Authentication result:
C3

Local encryption key:
C5

App lock preference:
C3

Failed authentication count:
C2/C3
```

---

# 130. Example Feature Review — Call

```text
Audio/video:
C4

Call encryption/session material:
C5

Call metadata:
C3/C4

ICE/network metadata:
C3

Analytics:
Aggregated technical metrics only
```

---

# 131. Example Feature Review — Snap

```text
Snap plaintext:
C4

Snap ciphertext:
C4

Snap key:
C5

Expiration timestamp:
C3/C4

Deletion event:
C2/C3
```

---

# 132. Data Breach Classification

If the following is leaked:

### Public branding

```text
C0
```

Impact is limited.

### Account metadata

```text
C3
```

Treat as a privacy incident.

### Message ciphertext

```text
C4
```

Treat as a high-sensitivity security/privacy incident even if plaintext is not directly available.

### Private keys

```text
C5
```

Treat as a critical cryptographic incident.

---

# 133. Incident Severity by Data Classification

| Classification | Default Incident Severity |
| -------------- | ------------------------- |
| C0             | Low                       |
| C1             | Low/Moderate              |
| C2             | Moderate                  |
| C3             | High                      |
| C4             | High/Critical             |
| C5             | Critical                  |

Actual incident severity must consider:

* scope
* exploitability
* affected users
* duration
* attacker access
* data sensitivity
* regulatory obligations

---

# 134. Data Breach Response

When C4/C5 data may be compromised:

```text
Detect
 ↓
Contain
 ↓
Identify affected data
 ↓
Identify affected devices
 ↓
Revoke compromised credentials
 ↓
Rotate keys where required
 ↓
Invalidate sessions
 ↓
Investigate
 ↓
Notify according to applicable requirements
 ↓
Recover
 ↓
Post-incident review
```

---

# 135. Classification Audit

Data classification SHOULD be reviewed:

* before every major feature
* during architecture changes
* during security reviews
* after incidents
* during major third-party integration changes
* before production launch
* periodically after launch

---

# 136. Ownership

Each data domain SHOULD have an owner.

Example:

| Domain          | Owner            |
| --------------- | ---------------- |
| Account         | Backend          |
| Identity        | Security/Crypto  |
| Messages        | Messaging        |
| Media           | Media            |
| Calls           | Realtime         |
| Notifications   | Platform         |
| Analytics       | Data             |
| Security Events | Security         |
| Infrastructure  | DevOps           |
| Privacy         | Product/Security |

---

# 137. Developer Checklist

Before adding a new data field:

* [ ] Purpose documented
* [ ] Classification assigned
* [ ] Storage location defined
* [ ] Encryption requirement defined
* [ ] Access roles defined
* [ ] Retention defined
* [ ] Deletion defined
* [ ] Logging reviewed
* [ ] Analytics reviewed
* [ ] Backup behavior reviewed
* [ ] Threat model updated if required

---

# 138. API Developer Checklist

Before exposing a field:

* [ ] Classification assigned
* [ ] Authorization checked
* [ ] Response minimized
* [ ] Sensitive values redacted
* [ ] Logs reviewed
* [ ] Cache behavior reviewed
* [ ] Client storage reviewed
* [ ] Error responses reviewed

---

# 139. Frontend Developer Checklist

Before displaying private data:

* [ ] Local storage requirement reviewed
* [ ] Screenshot exposure reviewed
* [ ] App-switcher exposure reviewed
* [ ] Clipboard behavior reviewed
* [ ] Analytics reviewed
* [ ] Error handling reviewed
* [ ] Crash reporting reviewed
* [ ] Background behavior reviewed

---

# 140. Backend Developer Checklist

Before persisting data:

* [ ] Classification assigned
* [ ] Encryption requirement implemented
* [ ] Access controls implemented
* [ ] Retention configured
* [ ] Deletion path implemented
* [ ] Backup implications reviewed
* [ ] Logs redacted
* [ ] Metrics redacted
* [ ] Admin access reviewed

---

# 141. Data Classification Invariants

The following MUST always remain true.

## INV-DATA-001

C4 plaintext conversation content MUST NOT be stored on the backend.

## INV-DATA-002

C5 private cryptographic keys MUST NOT be stored in plaintext on backend infrastructure.

## INV-DATA-003

C4 media MUST be encrypted before server upload.

## INV-DATA-004

C5 secrets MUST NOT appear in logs.

## INV-DATA-005

C4 plaintext MUST NOT appear in analytics.

## INV-DATA-006

Push notifications MUST NOT contain sensitive plaintext communication content.

## INV-DATA-007

Temporary credentials MUST expire.

## INV-DATA-008

Data classification MUST be assigned before introducing a new persistent data field.

## INV-DATA-009

Backups MUST preserve the security classification of the original data.

## INV-DATA-010

Higher-sensitivity data MUST NOT be downgraded merely because it is encrypted.

---

# 142. Final Data Architecture

```text
                         QUEPII DATA
                              │
          ┌───────────────────┼───────────────────┐
          │                   │                   │
          ▼                   ▼                   ▼
      ACCOUNT             CONTENT             SECURITY
       DATA                DATA                 DATA
        │                   │                   │
        C3              ┌───┴────┐           C2/C5
                        │        │
                       C4       C5
                    Private   Crypto
                    Content   Secrets
                        │
                        ▼
                  ENDPOINT ONLY
                        │
                        ▼
                    E2EE Layer
                        │
                        ▼
                    Ciphertext
                        │
                        ▼
                    BACKEND
                        │
          ┌─────────────┼─────────────┐
          ▼             ▼             ▼
       Database       Redis       Object Store
          │             │             │
         C3/C4         C2/C3          C4
```

---

# 143. Final Classification Summary

The most important Quepii classifications are:

```text
C0
Public information

C1
Internal operational information

C2
Confidential infrastructure/security information

C3
Private account, device, relationship and metadata

C4
Private communication content

C5
Cryptographic and authentication secrets
```

The most important boundary is:

```text
                  SERVER TRUST BOUNDARY
                         │
                         ▼

C3 Metadata  ───────────────► Backend
C4 Ciphertext ──────────────► Backend
C4 Plaintext ───────────────► Endpoint ONLY
C5 Secrets ─────────────────► Endpoint ONLY
```

---

# 144. Final Principle

Quepii MUST treat data according to the following hierarchy:

> **Public data may be public. Internal data must be controlled. Personal data must be minimized. Private communication must be end-to-end encrypted. Cryptographic secrets must remain under endpoint control.**

The classification system exists to ensure that a feature cannot accidentally weaken the privacy architecture simply because its data was not explicitly classified.

**When in doubt, classify upward, minimize collection, keep the data on-device, and avoid putting plaintext into infrastructure.**
