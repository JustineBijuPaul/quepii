# API_SPEC.md

# Quepii API Specification

**Document Version:** 1.0
**Status:** Normative
**Product:** Quepii
**Platforms:** Android, iOS, Web
**API Style:** REST + WebSocket
**Transport:** HTTPS / WSS
**Primary Format:** JSON
**Authentication:** Short-lived access tokens + refresh/session mechanism
**Encryption Model:** TLS + application-layer E2EE
**Primary Backend:** Modular backend service
**Database:** PostgreSQL
**Realtime:** WebSocket
**Media Transport:** Encrypted object storage + authenticated upload/download
**Calls:** WebRTC with backend signaling

---

# 1. Purpose

This document defines the public and internal API contract for Quepii.

It specifies:

* API architecture
* URL structure
* authentication
* authorization
* request/response conventions
* error handling
* user APIs
* device APIs
* connection APIs
* cryptographic key APIs
* messaging APIs
* media APIs
* voice-note APIs
* snap APIs
* sticker APIs
* social-link APIs
* presence APIs
* notification APIs
* WebSocket events
* WebRTC signaling
* security requirements
* rate limits
* idempotency
* pagination
* synchronization
* deletion
* API versioning
* observability
* abuse prevention
* testing requirements

The API MUST preserve the fundamental Quepii architecture:

> **Clients encrypt private content. The backend authenticates, authorizes, routes, stores, and synchronizes ciphertext and minimal metadata.**

---

# 2. Core API Principles

The API follows these principles:

```text
1. TLS everywhere
2. E2EE for private communication
3. Never accept plaintext private messages
4. Never return private keys
5. Authenticate every protected request
6. Authorize every resource access
7. Minimize metadata
8. Rate-limit security-sensitive endpoints
9. Make state-changing operations idempotent where possible
10. Never expose secrets in URLs
11. Never log sensitive payloads
12. Validate all client input
13. Use explicit API versions
14. Fail closed
15. Never trust client-provided authorization state
```

---

# 3. API Base URL

Production:

```text
https://api.quepii.com/v1
```

WebSocket:

```text
wss://api.quepii.com/v1/ws
```

The actual production domain may differ by deployment.

Development:

```text
https://api.dev.quepii.com/v1
```

Staging:

```text
https://api.staging.quepii.com/v1
```

---

# 4. Versioning

All public APIs MUST be versioned.

Current version:

```text
/v1
```

Example:

```text
GET /v1/me
```

Breaking API changes require a new major version:

```text
/v2
```

Non-breaking additions may be introduced within the current version.

---

# 5. HTTP Requirements

All production API traffic MUST use:

```text
HTTPS
TLS 1.2+
```

TLS 1.3 SHOULD be preferred where supported.

Plain HTTP MUST NOT be used for authenticated or private API operations.

HTTP requests should redirect only where appropriate; sensitive requests SHOULD NOT depend on redirects.

---

# 6. HTTP Methods

| Method | Purpose           |
| ------ | ----------------- |
| GET    | Retrieve resource |
| POST   | Create/action     |
| PUT    | Full replacement  |
| PATCH  | Partial update    |
| DELETE | Delete resource   |

---

# 7. Content Type

Requests containing JSON:

```http
Content-Type: application/json
```

Responses:

```http
Content-Type: application/json
```

Binary encrypted media SHOULD use direct object-storage upload/download rather than JSON/base64 transport.

---

# 8. Request ID

Every API request SHOULD receive a unique request ID.

Example:

```http
X-Request-ID: 01JQPII7KX7V...
```

The server SHOULD return the same identifier:

```http
X-Request-ID: 01JQPII7KX7V...
```

Request IDs MUST NOT contain sensitive user content.

---

# 9. Authentication

Protected APIs require:

```http
Authorization: Bearer <access_token>
```

Access tokens are classified as C5.

They MUST NOT be:

* logged
* placed in URLs
* included in analytics
* stored insecurely

---

# 10. Access Token

Recommended properties:

```text
Short-lived
Audience restricted
Issuer validated
Device/session bound where appropriate
Revocable
```

Example:

```json
{
  "sub": "user_01...",
  "device_id": "device_01...",
  "session_id": "session_01...",
  "iat": 1790000000,
  "exp": 1790000900,
  "iss": "quepii"
}
```

The exact token format is implementation-dependent.

---

# 11. Refresh Token

Refresh/session credentials MUST be protected as C5.

Refresh operations SHOULD support:

* rotation
* revocation
* reuse detection
* device/session association

Example:

```http
POST /v1/auth/refresh
```

Request:

```json
{
  "refresh_token": "..."
}
```

Response:

```json
{
  "access_token": "...",
  "expires_in": 900,
  "token_type": "Bearer"
}
```

The API MUST NOT return unnecessary identity or private data from refresh endpoints.

---

# 12. Authentication Endpoints

```text
POST /auth/register
POST /auth/login
POST /auth/verify
POST /auth/refresh
POST /auth/logout
POST /auth/logout-all
POST /auth/revoke-session
POST /auth/recover
```

Exact authentication methods may include:

* email
* phone
* passkey/WebAuthn
* OAuth where supported
* device verification

The final authentication mechanism must be defined in the security specification.

---

# 13. Registration

```http
POST /v1/auth/register
```

Example:

```json
{
  "email": "user@example.com"
}
```

Response:

```json
{
  "verification_required": true,
  "verification_id": "verification_01..."
}
```

The API MUST NOT automatically create a connected partner relationship during registration.

---

# 14. Verification

```http
POST /v1/auth/verify
```

Example:

```json
{
  "verification_id": "verification_01...",
  "code": "123456"
}
```

Response:

```json
{
  "user_id": "user_01...",
  "session": {
    "access_token": "...",
    "expires_in": 900
  }
}
```

Verification attempts MUST be rate-limited.

---

# 15. Logout

```http
POST /v1/auth/logout
```

The server SHOULD:

* invalidate current session
* invalidate associated refresh token
* remove active authentication state
* preserve required security audit records

---

# 16. Logout All Devices

```http
POST /v1/auth/logout-all
```

This invalidates active sessions.

It SHOULD require recent authentication or equivalent step-up authentication.

---

# 17. User API

```text
GET    /me
PATCH  /me
DELETE /me
```

---

# 18. Get Current User

```http
GET /v1/me
```

Response:

```json
{
  "id": "user_01...",
  "username": "alex",
  "display_name": "Alex",
  "profile_photo": {
    "media_id": "media_01..."
  },
  "created_at": "2026-10-01T10:00:00Z"
}
```

Private conversation content MUST NOT be returned.

---

# 19. Update Profile

```http
PATCH /v1/me
```

Example:

```json
{
  "display_name": "Alex",
  "username": "alex"
}
```

Only allowed profile fields may be modified.

The backend MUST ignore unauthorized fields rather than trusting arbitrary client objects.

---

# 20. Delete Account

```http
DELETE /v1/me
```

Account deletion SHOULD require recent authentication.

The deletion process must cover:

```text
account
sessions
devices
connection
messages
media metadata
object storage
notifications
caches
search indexes
backups according to lifecycle
```

---

# 21. Device Model

Each physical installation is a separate device.

Example:

```text
User
 ├── Android Device
 ├── iPhone
 └── Web Device
```

Each device has:

```text
device_id
identity public key
device metadata
session state
verification status
```

---

# 22. Device APIs

```text
GET    /devices
POST   /devices
GET    /devices/:deviceId
DELETE /devices/:deviceId
POST   /devices/:deviceId/revoke
POST   /devices/:deviceId/verify
```

---

# 23. Register Device

```http
POST /v1/devices
```

Example:

```json
{
  "device_id": "device_01...",
  "platform": "android",
  "identity_key": {
    "algorithm": "...",
    "public_key": "..."
  },
  "signed_pre_key": {
    "key_id": "spk_01...",
    "public_key": "...",
    "signature": "..."
  }
}
```

Private keys MUST NOT be submitted.

---

# 24. Device Metadata

Allowed:

```json
{
  "platform": "android",
  "app_version": "1.0.0",
  "os_version": "15"
}
```

The API SHOULD avoid collecting unnecessary hardware fingerprints.

---

# 25. Device Revocation

```http
POST /v1/devices/:deviceId/revoke
```

Response:

```json
{
  "revoked": true
}
```

Revocation MUST prevent the device from creating new authorized sessions.

Existing cryptographic sessions SHOULD be invalidated or rotated according to `CRYPTOGRAPHY_SPEC.md`.

---

# 26. Cryptographic Key API

The backend may store public key material required to establish E2EE sessions.

```text
GET  /crypto/prekeys
POST /crypto/prekeys
GET  /crypto/prekeys/:deviceId
POST /crypto/prekeys/rotate
```

Private keys are never accepted.

---

# 27. Pre-Key Bundle

Example response:

```json
{
  "device_id": "device_01...",
  "identity_key": "...",
  "signed_pre_key": {
    "id": "spk_01...",
    "public_key": "...",
    "signature": "..."
  },
  "one_time_pre_key": {
    "id": "opk_01...",
    "public_key": "..."
  }
}
```

The exact cryptographic protocol is defined by:

```text
CRYPTOGRAPHY_SPEC.md
```

The API MUST NOT invent cryptographic semantics.

---

# 28. Public Key Integrity

The backend MUST authenticate ownership of key records.

A malicious client MUST NOT be able to overwrite another user's cryptographic identity.

Identity-key changes SHOULD generate security events.

---

# 29. Connection Model

Quepii permits exactly one active partner relationship per user.

Invariant:

```text
A → B
```

means:

```text
A cannot simultaneously connect to C
```

and:

```text
B cannot simultaneously connect to C
```

unless the existing relationship is explicitly terminated.

---

# 30. Connection APIs

```text
GET  /connection
POST /connection/invite
POST /connection/redeem
POST /connection/accept
POST /connection/reject
POST /connection/disconnect
```

---

# 31. Generate Connection Invitation

```http
POST /v1/connection/invite
```

Response:

```json
{
  "invitation_id": "invite_01...",
  "token": "...",
  "expires_at": "2026-10-01T10:10:00Z"
}
```

The token is C5.

It MUST:

* expire
* be single-use
* be rate-limited
* be invalidated after redemption

---

# 32. QR Code

The QR code SHOULD encode a short-lived connection credential.

It MUST NOT contain:

* private keys
* permanent authentication tokens
* passwords
* session tokens

---

# 33. Redeem Connection

```http
POST /v1/connection/redeem
```

Example:

```json
{
  "token": "..."
}
```

The server validates:

```text
token
expiration
single-use state
requesting user
existing connection state
rate limits
```

---

# 34. Connection Race Condition

The backend MUST perform connection creation transactionally.

Example:

```text
User A requests B
User A requests C
```

Only one operation may succeed.

The database MUST enforce the invariant.

Application-level checks alone are insufficient.

---

# 35. Connection Response

```json
{
  "connection_id": "connection_01...",
  "partner": {
    "user_id": "user_02...",
    "display_name": "Taylor"
  },
  "status": "connected",
  "created_at": "2026-10-01T10:20:00Z"
}
```

---

# 36. Disconnect

```http
POST /v1/connection/disconnect
```

This operation SHOULD require recent authentication.

Depending on product policy, disconnecting may:

* terminate messaging access
* invalidate pending sessions
* revoke connection-specific credentials
* preserve or delete conversation history

The exact behavior must be defined in product policy.

---

# 37. Messaging API

Core endpoints:

```text
POST /messages
GET  /messages
GET  /messages/:messageId
POST /messages/:messageId/ack
POST /messages/:messageId/read
DELETE /messages/:messageId
```

---

# 38. Fundamental Messaging Rule

The API MUST NOT accept:

```json
{
  "text": "I love you"
}
```

as the server-side message payload for E2EE messaging.

Instead it should receive an encrypted envelope.

---

# 39. Encrypted Message Envelope

Example:

```json
{
  "message_id": "msg_01...",
  "conversation_id": "conversation_01...",
  "sender_device_id": "device_01...",
  "recipient_device_id": "device_02...",
  "ciphertext": "...",
  "algorithm": "...",
  "protocol_version": 1,
  "message_type": "text",
  "client_created_at": "2026-10-01T10:20:00Z"
}
```

The actual cryptographic structure is defined by `CRYPTOGRAPHY_SPEC.md`.

---

# 40. Server Responsibilities

The server MAY:

```text
authenticate sender
authorize conversation
validate envelope structure
assign server timestamp
persist ciphertext
route ciphertext
generate delivery events
enforce size limits
enforce rate limits
```

The server MUST NOT:

```text
decrypt message
inspect message plaintext
generate message encryption keys
modify ciphertext
```

---

# 41. Message ID

The client SHOULD generate an idempotency-safe message identifier.

Example:

```text
msg_01J...
```

The backend MUST reject conflicting reuse.

---

# 42. Message Creation

```http
POST /v1/messages
```

Example:

```json
{
  "message_id": "msg_01...",
  "conversation_id": "conversation_01...",
  "recipient_device_id": "device_02...",
  "ciphertext": "...",
  "message_type": "text",
  "protocol_version": 1
}
```

Response:

```json
{
  "message_id": "msg_01...",
  "status": "accepted",
  "server_received_at": "2026-10-01T10:20:01Z"
}
```

---

# 43. Message Size

The backend MUST enforce maximum encrypted message size.

Recommended starting limit:

```text
256 KB
```

Large content should use media upload APIs.

The exact limit can be adjusted after performance testing.

---

# 44. Message Types

Possible types:

```text
text
media
voice_note
sticker
snap
link
system
call_event
```

The backend SHOULD validate the type but MUST NOT need to inspect private content.

---

# 45. Message Metadata

Allowed server metadata may include:

```text
message_id
conversation_id
sender_device_id
recipient_device_id
created_at
delivery status
message_type
ciphertext size
```

The server SHOULD avoid storing unnecessary metadata.

---

# 46. Message Ordering

The server MUST NOT rely exclusively on timestamps for ordering.

The client cryptographic/session protocol should provide appropriate ordering information.

Server timestamps are transport metadata, not authoritative cryptographic sequence numbers.

---

# 47. Message Delivery

```http
POST /v1/messages/:messageId/ack
```

Example:

```json
{
  "status": "delivered"
}
```

Allowed statuses:

```text
accepted
delivered
read
failed
```

The exact state machine should be monotonic where practical.

---

# 48. Read Receipts

```http
POST /v1/messages/:messageId/read
```

Response:

```json
{
  "message_id": "msg_01...",
  "status": "read"
}
```

Read receipts are metadata and may reveal user behavior.

They MUST be privacy-controlled.

---

# 49. Message Deletion

```http
DELETE /v1/messages/:messageId
```

Deletion semantics MUST be explicitly defined:

```text
delete for me
delete for both
server deletion
local deletion
cryptographic deletion
```

The API MUST NOT claim deletion from recipient-controlled storage when that cannot technically be guaranteed.

---

# 50. Offline Synchronization

```http
GET /v1/sync
```

Example:

```http
GET /v1/sync?cursor=cursor_01...
```

Response:

```json
{
  "items": [
    {
      "type": "message",
      "message": {
        "message_id": "msg_01...",
        "ciphertext": "..."
      }
    }
  ],
  "next_cursor": "cursor_02..."
}
```

---

# 51. Sync Cursor

Cursors MUST be opaque.

Clients MUST NOT construct cursors manually.

Example:

```text
cursor=eyJvZmZzZXQiOi...
```

The server MAY internally encode:

```text
sequence
timestamp
partition
```

but clients must treat the value as opaque.

---

# 52. Sync Idempotency

Repeated sync requests with the same cursor SHOULD produce consistent results until the cursor expires.

Duplicate messages MUST NOT cause duplicate local message records.

---

# 53. Media API

```text
POST /media/upload-session
POST /media/complete
GET  /media/:mediaId
DELETE /media/:mediaId
```

---

# 54. Media Upload Flow

Recommended:

```text
Client
 │
 ├── Encrypt media locally
 │
 ▼
Backend
 │
 ├── authorize upload
 │
 ▼
Pre-signed object storage URL
 │
 ▼
Object Storage
 │
 └── encrypted blob
```

---

# 55. Create Upload Session

```http
POST /v1/media/upload-session
```

Example:

```json
{
  "media_type": "image/jpeg",
  "size": 482193,
  "sha256": "...",
  "encryption_version": 1
}
```

The hash is of the encrypted object unless otherwise explicitly defined.

---

# 56. Upload Session Response

```json
{
  "media_id": "media_01...",
  "upload_url": "...",
  "expires_at": "2026-10-01T10:30:00Z"
}
```

The URL MUST NOT contain application decryption keys.

---

# 57. Media Encryption

The client MUST encrypt media before upload.

Example conceptual flow:

```text
Original file
     │
     ▼
Random media key
     │
     ▼
AEAD encryption
     │
     ▼
Encrypted blob
     │
     ▼
Object storage
```

The media key is delivered through the E2EE message layer.

---

# 58. Complete Upload

```http
POST /v1/media/complete
```

Example:

```json
{
  "media_id": "media_01...",
  "encrypted_size": 489102,
  "ciphertext_hash": "..."
}
```

Response:

```json
{
  "media_id": "media_01...",
  "status": "ready"
}
```

---

# 59. Media Download Authorization

```http
GET /v1/media/:mediaId
```

The server MUST verify that the authenticated user belongs to the connection authorized to access the media.

Authorization MUST be performed server-side.

---

# 60. Media Content

The API returns or redirects to encrypted content.

The server MUST NOT decrypt the blob.

The client performs decryption.

---

# 61. Media Access URLs

Temporary signed URLs MAY be used.

They MUST:

* expire quickly
* be scoped
* not contain decryption keys
* not grant unrelated object access

---

# 62. Voice Note API

Voice notes use the media API plus a message envelope.

Flow:

```text
Record
 ↓
Encrypt
 ↓
Upload
 ↓
Create encrypted message
 ↓
Deliver
```

There SHOULD NOT be a server endpoint that accepts raw voice audio for storage.

---

# 63. Sticker API

Built-in/public sticker metadata:

```http
GET /v1/stickers/packs
GET /v1/stickers/packs/:packId
```

Private custom stickers may use:

```text
encrypted media
+
E2EE message metadata
```

---

# 64. Snap API

```text
POST   /snaps
GET    /snaps
POST   /snaps/:snapId/open
POST   /snaps/:snapId/ack
DELETE /snaps/:snapId
```

Snap content MUST be encrypted before upload.

---

# 65. Snap Open

```http
POST /v1/snaps/:snapId/open
```

Response:

```json
{
  "snap_id": "snap_01...",
  "opened_at": "2026-10-01T11:00:00Z"
}
```

The API should not return a plaintext snap.

---

# 66. Snap Expiration

The backend MUST enforce server-side expiration metadata.

However:

> Expiration does not guarantee that a recipient has not copied the content.

The API MUST NOT promise physical destruction of all possible copies.

---

# 67. Social Link API

Social links can be sent as E2EE message content.

Optional preview API:

```http
POST /v1/link-preview
```

However, the backend SHOULD avoid receiving private URLs unnecessarily.

Preferred architecture:

```text
Private URL
 ↓
Client
 ↓
Local preview generation
```

where technically feasible.

---

# 68. Presence API

```text
GET /v1/presence
POST /v1/presence
```

Most presence updates SHOULD use WebSocket (`presence.update`, `typing.start`/`typing.stop`) rather than repeated REST calls.

Example:

```json
{
  "state": "online"
}
```

Implemented: couple-scoped Redis presence; unauthorized users receive `PRESENCE_NOT_AUTHORIZED`.

---

# 69. Presence Privacy

The backend MUST enforce configured privacy settings.

A client MUST NOT be allowed to override:

```text
show_online=false
```

by simply sending:

```json
{
  "show_online": true
}
```

---

# 70. WebSocket

Connection:

```text
wss://api.quepii.com/v1/ws
```

Authentication should occur using a secure authenticated mechanism.

The WebSocket connection MUST NOT be considered authorized merely because the TCP connection exists.

---

# 71. WebSocket Authentication

Possible flow:

```text
HTTPS authentication
        │
        ▼
short-lived WS credential
        │
        ▼
WSS connection
```

Long-lived secrets SHOULD NOT be placed directly into URLs.

---

# 72. WebSocket Event Envelope

Example:

```json
{
  "event_id": "evt_01...",
  "type": "message.new",
  "timestamp": "2026-10-01T10:20:00Z",
  "payload": {
    "message_id": "msg_01...",
    "ciphertext": "..."
  }
}
```

---

# 73. Event IDs

Every important realtime event SHOULD have a unique event ID.

This allows:

* deduplication
* replay handling
* debugging
* synchronization

---

# 74. Core WebSocket Events

```text
connection.updated
device.updated

message.new
message.accepted
message.delivered
message.read
message.deleted

presence.updated
typing.started
typing.stopped

media.ready

snap.created
snap.opened
snap.expired

call.incoming
call.accepted
call.rejected
call.ended

security.device_added
security.device_revoked
security.identity_changed
```

---

# 75. Message Event

```json
{
  "type": "message.new",
  "payload": {
    "message_id": "msg_01...",
    "conversation_id": "conversation_01...",
    "ciphertext": "...",
    "message_type": "text"
  }
}
```

The payload remains encrypted.

---

# 76. WebSocket Delivery Guarantees

WebSocket is not a permanent storage mechanism.

Clients MUST assume:

```text
events can be missed
connections can drop
events can duplicate
events can arrive late
```

The sync API remains authoritative for recovery.

---

# 77. WebSocket Reconnection

Recommended flow:

```text
Disconnect
   ↓
Reconnect
   ↓
Authenticate
   ↓
Resume cursor
   ↓
Sync missed events
   ↓
Return to realtime
```

---

# 78. Typing Events

Example:

```json
{
  "type": "typing.started",
  "payload": {}
}
```

Typing state SHOULD expire automatically.

The server MUST NOT permanently store typing state.

---

# 79. Calling API

WebRTC calls use backend signaling.

Endpoints:

```text
POST /calls
POST /calls/:callId/offer
POST /calls/:callId/answer
POST /calls/:callId/ice
POST /calls/:callId/end
```

---

# 80. Call Creation

```http
POST /v1/calls
```

Response:

```json
{
  "call_id": "call_01...",
  "status": "ringing"
}
```

---

# 81. WebRTC Offer

```http
POST /v1/calls/:callId/offer
```

Payload:

```json
{
  "sdp": "..."
}
```

SDP may contain network/session metadata and MUST be treated as sensitive operational data.

---

# 82. WebRTC Answer

```http
POST /v1/calls/:callId/answer
```

Payload:

```json
{
  "sdp": "..."
}
```

---

# 83. ICE Candidates

```http
POST /v1/calls/:callId/ice
```

Example:

```json
{
  "candidate": "...",
  "sdp_mid": "0",
  "sdp_m_line_index": 0
}
```

The backend MUST authorize the call before accepting candidates.

---

# 84. Call End

```http
POST /v1/calls/:callId/end
```

The server should record minimal call lifecycle metadata.

The backend MUST NOT receive decrypted audio/video.

---

# 85. STUN/TURN Credentials

TURN credentials SHOULD be short-lived.

The API may provide:

```http
GET /v1/calls/turn-credentials
```

Response:

```json
{
  "username": "...",
  "credential": "...",
  "ttl": 300,
  "servers": [
    {
      "urls": [
        "turn:turn.quepii.com:3478"
      ]
    }
  ]
}
```

Credentials are sensitive and MUST be short-lived.

---

# 86. WebRTC Encryption

WebRTC normally uses encrypted transport.

Quepii MUST distinguish:

```text
WebRTC transport encryption
```

from:

```text
application-level E2EE guarantees
```

If the product promises strict endpoint-only call confidentiality, the call architecture must ensure that media infrastructure cannot decrypt the call.

---

# 87. Push Notification API

```text
POST /notifications/devices
DELETE /notifications/devices/:deviceId
PATCH /notifications/preferences
```

---

# 88. Register Push Token

```http
POST /v1/notifications/devices
```

Example:

```json
{
  "platform": "android",
  "token": "...",
  "app_version": "1.0.0"
}
```

Push tokens are sensitive metadata.

---

# 89. Push Payload

Preferred:

```json
{
  "type": "message",
  "message_id": "msg_01..."
}
```

Avoid:

```json
{
  "type": "message",
  "body": "I miss you"
}
```

---

# 90. Privacy Notifications

Users SHOULD be able to choose:

```text
show preview
hide preview
generic notification
disable message notifications
```

Sensitive content should be hidden by default where appropriate.

---

# 91. Security API

```text
GET  /security/events
GET  /security/sessions
POST /security/sessions/:id/revoke
POST /security/identity/verify
```

---

# 92. Security Events

Example:

```json
{
  "event_id": "sec_01...",
  "type": "device_added",
  "device_id": "device_02...",
  "created_at": "2026-10-01T10:00:00Z"
}
```

The security-event API MUST NOT expose private conversation content.

---

# 93. Identity Verification

The exact cryptographic verification mechanism is defined in:

```text
CRYPTOGRAPHY_SPEC.md
```

Possible UX:

```text
Safety number
QR verification
Device fingerprint
Key verification
```

The API transports verification data but does not invent the cryptographic trust model.

---

# 94. Block API

Depending on product requirements:

```text
POST /v1/blocks
GET /v1/blocks
DELETE /v1/blocks/:userId
```

Implemented: partner-only block creates a durable `blocks` row, disconnects an active couple if present, ends active calls, and rejects subsequent messages/calls/presence/invite redemption. Unblock does not auto-reconnect.

Because Quepii is intentionally 1-to-1, blocking semantics should primarily protect against:

* future reconnection
* invitations
* unwanted communication
* abuse

---

# 95. Report API

```http
POST /v1/reports
```

Example:

```json
{
  "category": "abuse",
  "context": {
    "message_id": "msg_01..."
  }
}
```

The report MUST NOT automatically expose plaintext message content to the server if the system otherwise promises E2EE.

If users voluntarily submit content for moderation, that must be an explicit user action and separately classified.

---

# 96. Abuse Prevention

Security-sensitive endpoints MUST be rate-limited.

High-risk endpoints:

```text
/auth/register
/auth/login
/auth/verify
/auth/recover

/connection/invite
/connection/redeem

/devices
/crypto/prekeys

/media/upload-session

/calls
```

---

# 97. Rate Limit Response

Use:

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 30
```

Example:

```json
{
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests.",
    "request_id": "req_01..."
  }
}
```

Do not expose internal rate-limit algorithms.

---

# 98. API Error Format

All API errors SHOULD use:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable safe message.",
    "request_id": "req_01..."
  }
}
```

Optional:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request.",
    "fields": {
      "username": "Invalid format."
    }
  }
}
```

---

# 99. Error Codes

Recommended:

```text
AUTH_REQUIRED
AUTH_INVALID
AUTH_EXPIRED
AUTH_REVOKED

FORBIDDEN
NOT_FOUND

VALIDATION_ERROR
CONFLICT

RATE_LIMITED
TOO_LARGE

CONNECTION_REQUIRED
CONNECTION_ALREADY_EXISTS
CONNECTION_TOKEN_EXPIRED
CONNECTION_TOKEN_USED

DEVICE_REVOKED
DEVICE_NOT_FOUND

MESSAGE_INVALID
MESSAGE_DUPLICATE
MESSAGE_TOO_LARGE
MESSAGE_NOT_FOUND

MEDIA_INVALID
MEDIA_EXPIRED
MEDIA_NOT_FOUND

CALL_NOT_FOUND
CALL_ENDED

INTERNAL_ERROR
SERVICE_UNAVAILABLE
```

---

# 100. Error Information Disclosure

Errors MUST NOT reveal:

```text
private keys
database queries
stack traces
internal hostnames
credentials
user secrets
other users' existence where enumeration is a concern
```

---

# 101. Resource Authorization

Every endpoint MUST verify:

```text
Who is calling?
Which resource?
Does this user own it?
Is the user a participant?
Is the device authorized?
Is the action allowed?
```

Never rely solely on:

```text
user_id from request body
```

---

# 102. Object-Level Authorization

This request:

```http
GET /v1/messages/msg_ABC
```

MUST NOT return the message merely because the requester knows the message ID.

The backend MUST verify authorization.

---

# 103. ID Enumeration

IDs SHOULD be non-sequential and difficult to guess.

Prefer:

```text
msg_01J...
```

over:

```text
msg/10001
```

This does not replace authorization.

---

# 104. Input Validation

All API input MUST be validated.

Validate:

```text
type
length
format
encoding
size
allowed enum values
required fields
nested structures
```

---

# 105. JSON Depth

The API SHOULD limit deeply nested JSON payloads to prevent parser abuse.

---

# 106. Content-Type Validation

The server MUST validate declared content type against expected payload format.

Never assume:

```text
Content-Type: image/jpeg
```

means the uploaded content is actually a JPEG.

---

# 107. File Validation

Encrypted media uploads SHOULD validate:

```text
size
hash
object metadata
upload completion
storage ownership
```

The backend does not need to decrypt the file to enforce transport/storage controls.

---

# 108. Idempotency

State-changing requests SHOULD support:

```http
Idempotency-Key: <unique-value>
```

Especially:

```text
message creation
media upload sessions
connection creation
call creation
payments if ever added
```

---

# 109. Idempotency Example

```http
POST /v1/messages
Idempotency-Key: 01J...
```

If the same request is retried:

```text
same logical result
```

should be returned rather than creating duplicate messages.

---

# 110. Pagination

Collection endpoints SHOULD use cursor-based pagination.

Example:

```http
GET /v1/messages?cursor=abc&limit=50
```

Response:

```json
{
  "items": [],
  "next_cursor": "xyz"
}
```

---

# 111. Pagination Limits

Recommended:

```text
default: 50
maximum: 100
```

The backend may use lower limits for expensive endpoints.

---

# 112. Message History Pagination

Message history MUST be ordered consistently.

Recommended:

```text
newest → oldest
```

or another documented ordering.

Clients MUST NOT assume timestamp uniqueness.

---

# 113. Cache Control

Private API responses SHOULD use restrictive cache headers.

Example:

```http
Cache-Control: no-store
```

for highly sensitive responses.

---

# 114. CORS

Web APIs MUST use an explicit allowlist.

Do NOT use:

```http
Access-Control-Allow-Origin: *
```

for authenticated private APIs.

Allowed origins SHOULD include only official Quepii domains.

---

# 115. CSRF

If browser authentication uses cookies, CSRF protection is mandatory.

If bearer tokens are used in Authorization headers, CSRF exposure is reduced but XSS protection remains critical.

---

# 116. Web Security Headers

The web application SHOULD use:

```text
Content-Security-Policy
Strict-Transport-Security
X-Content-Type-Options
Referrer-Policy
Permissions-Policy
```

Exact policy is defined by the web security specification.

---

# 117. SSR Restrictions

The Web frontend MUST avoid accidentally rendering private decrypted conversation content into server-side logs, HTML, telemetry, or caching layers.

Private decrypted content should remain client-side where practical.

---

# 118. Mobile API Security

Mobile clients MUST use:

* secure token storage
* TLS
* platform secure storage
* certificate validation according to platform standards
* device-bound cryptographic storage where appropriate

---

# 119. Certificate Pinning

Certificate pinning may be considered for native clients if operationally justified.

If implemented:

* rotation procedures are mandatory
* emergency fallback must be planned
* pinning failures must not permanently brick clients

---

# 120. API Gateway

The gateway may perform:

```text
TLS termination
authentication
rate limiting
request-size enforcement
WAF controls
routing
request IDs
basic abuse prevention
```

It MUST NOT decrypt E2EE application content.

---

# 121. Service-to-Service Authentication

Internal services MUST authenticate each other.

Options include:

```text
mTLS
signed service tokens
cloud workload identity
```

Internal trust must not be assumed simply because traffic is inside the VPC.

---

# 122. Service Authorization

Every internal service should receive only required permissions.

Example:

```text
Messaging Service
    ↓
messages + connection metadata

Notification Service
    ↓
push tokens + event references

Media Service
    ↓
encrypted media metadata
```

No service should automatically have access to all database tables.

---

# 123. Database Access

API services SHOULD access only required tables/queries.

Avoid a single unrestricted database credential shared by every service.

---

# 124. SQL Injection Protection

Use parameterized queries or safe ORM/query-builder mechanisms.

Never construct SQL using raw user input.

---

# 125. Mass Assignment Protection

Never map arbitrary request JSON directly onto database models.

Bad:

```text
Object.assign(user, request.body)
```

Use explicit field allowlists.

---

# 126. API Security Headers

Recommended:

```http
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
```

Other headers depend on the web/API architecture.

---

# 127. API Logging

Allowed:

```text
request_id
endpoint
HTTP status
latency
service
user_id where necessary
device_id where necessary
error code
```

Forbidden:

```text
message plaintext
media plaintext
private keys
access tokens
refresh tokens
passwords
session keys
media keys
```

---

# 128. Sensitive Headers

The following MUST be redacted:

```text
Authorization
Cookie
Set-Cookie
X-API-Key
refresh-token
```

---

# 129. Request Body Logging

Production request-body logging MUST be disabled for private endpoints.

If debugging is absolutely necessary, use controlled redaction and synthetic environments.

---

# 130. Audit Logging

State-changing security operations SHOULD generate audit events:

```text
login
logout
device added
device revoked
identity changed
connection created
connection disconnected
security setting changed
```

---

# 131. Audit Event Example

```json
{
  "event_id": "audit_01...",
  "type": "device_revoked",
  "actor_user_id": "user_01...",
  "device_id": "device_02...",
  "created_at": "2026-10-01T12:00:00Z"
}
```

No private message content should be included.

---

# 132. API Health Endpoints

Public:

```http
GET /health
```

Response:

```json
{
  "status": "ok"
}
```

Detailed internal health:

```http
GET /internal/health
```

must require internal authentication.

---

# 133. Readiness

```http
GET /ready
```

Checks whether the service can accept traffic.

---

# 134. Liveness

```http
GET /live
```

Should perform only lightweight checks.

It should not require a full database query unless specifically justified.

---

# 135. Maintenance Mode

During maintenance:

```http
503 Service Unavailable
Retry-After: 60
```

Sensitive internal maintenance information MUST NOT be exposed.

---

# 136. API Availability

The system SHOULD tolerate:

* client retries
* mobile network changes
* offline devices
* WebSocket disconnects
* duplicate requests
* delayed push notifications
* delayed media uploads

---

# 137. Offline Client Behavior

The client may queue encrypted outgoing messages locally.

The queue MUST contain:

```text
ciphertext
required routing metadata
```

not unnecessary plaintext.

Where plaintext is temporarily present before encryption, it should exist for the shortest practical period.

---

# 138. Offline Sync Security

On reconnect:

```text
authenticate
 ↓
authorize device
 ↓
sync encrypted events
 ↓
verify cryptographic state
 ↓
decrypt locally
```

---

# 139. Replay Protection

The backend MUST prevent replay of:

* connection tokens
* authentication challenges
* device registration operations
* security-sensitive commands

The cryptographic messaging layer MUST separately protect message replay.

---

# 140. Timestamp Validation

Client timestamps MUST NOT be trusted for authorization.

The server SHOULD record its own receive timestamp.

---

# 141. Clock Skew

The API SHOULD tolerate reasonable device clock differences.

Security-sensitive expiration must rely on trusted server time where necessary.

---

# 142. Request Size Limits

Recommended starting limits:

```text
JSON request: 1 MB
Message envelope: 256 KB
Upload metadata: 1 MB
WebSocket frame: 512 KB
```

Large media MUST use object storage.

Exact limits should be tuned through load testing.

---

# 143. Timeout Policy

API endpoints SHOULD have explicit timeouts.

Long-running operations should use asynchronous jobs instead of keeping HTTP connections open indefinitely.

---

# 144. Async Operations

For operations that may take longer:

```json
{
  "operation_id": "op_01...",
  "status": "processing"
}
```

The client may poll:

```http
GET /v1/operations/:operationId
```

---

# 145. Background Jobs

Potential jobs:

```text
media cleanup
expired token cleanup
snap expiration
notification delivery
security event processing
data deletion
backup processing
```

Background jobs MUST preserve data classification.

---

# 146. API and Encryption Boundary

The following architecture is mandatory:

```text
                  CLIENT
                    │
          ┌─────────┴─────────┐
          │                   │
     Plaintext             Crypto
          │                   │
          └─────────┬─────────┘
                    ▼
               Ciphertext
                    │
                   TLS
                    │
                    ▼
                 API
                    │
          ┌─────────┴─────────┐
          ▼                   ▼
       Database          Object Storage
      ciphertext          ciphertext
```

The API is not a decryption gateway.

---

# 147. Prohibited API Designs

The following are prohibited:

```text
POST /messages
{
  "text": "plaintext"
}
```

```text
POST /media
<plaintext image>
```

```text
GET /messages?user_id=...
```

without authorization.

```text
GET /media?key=<decryption-key>
```

```text
POST /decrypt
```

where the server decrypts private messages.

```text
POST /crypto/private-key
```

where clients upload private keys.

---

# 148. API Security Invariants

## INV-API-001

Every protected request MUST be authenticated.

## INV-API-002

Every resource access MUST be authorized.

## INV-API-003

Private message plaintext MUST NOT be accepted by the messaging API.

## INV-API-004

Private media MUST be encrypted before server upload.

## INV-API-005

Private keys MUST NOT be uploaded.

## INV-API-006

Authentication credentials MUST NOT be logged.

## INV-API-007

Connection redemption tokens MUST be single-use.

## INV-API-008

WebSocket connections MUST be authenticated.

## INV-API-009

WebSocket events MUST be recoverable through synchronization.

## INV-API-010

All state-changing endpoints MUST safely handle retries.

## INV-API-011

Push payloads MUST NOT contain sensitive plaintext.

## INV-API-012

Server-side services MUST NOT decrypt E2EE content.

---

# 149. API State Machine — Connection

```text
NONE
 │
 │ invite
 ▼
INVITED
 │
 ├── reject ───────► NONE
 │
 ├── expire ───────► NONE
 │
 └── accept
        │
        ▼
    CONNECTED
        │
        │ disconnect
        ▼
    DISCONNECTED
```

---

# 150. API State Machine — Message

```text
LOCAL
 │
 │ encrypted
 ▼
QUEUED
 │
 │ upload
 ▼
ACCEPTED
 │
 │ recipient receives
 ▼
DELIVERED
 │
 │ recipient opens
 ▼
READ
```

Possible terminal state:

```text
DELETED
```

---

# 151. API State Machine — Media

```text
REQUESTED
   │
   ▼
UPLOAD_AUTHORIZED
   │
   ▼
UPLOADING
   │
   ▼
UPLOADED
   │
   ▼
READY
   │
   ▼
DELETED / EXPIRED
```

---

# 152. API State Machine — Call

```text
IDLE
 │
 │ create
 ▼
RINGING
 │
 ├── reject ──► ENDED
 │
 ├── timeout ─► ENDED
 │
 └── accept
       │
       ▼
    CONNECTING
       │
       ▼
     ACTIVE
       │
       ▼
     ENDED
```

---

# 153. API Rate-Limit Categories

| Category       | Example            |
| -------------- | ------------------ |
| Authentication | Login/verification |
| Connection     | Invite/redeem      |
| Device         | Registration       |
| Crypto         | Pre-key operations |
| Messaging      | Message creation   |
| Media          | Upload session     |
| Calls          | Call creation      |
| Security       | Device revocation  |
| Account        | Recovery/deletion  |

Limits should be based on abuse potential rather than arbitrary global numbers.

---

# 154. Rate Limiting Dimensions

Possible dimensions:

```text
user
device
IP
connection
endpoint
authentication identity
network
```

Do not rely exclusively on IP because mobile users and shared networks can create false positives.

---

# 155. Abuse Detection

The backend may detect:

```text
credential stuffing
verification abuse
connection invitation abuse
token replay
media upload abuse
message flooding
call flooding
API enumeration
```

Detection systems MUST avoid inspecting E2EE plaintext.

---

# 156. API Metrics

Allowed metrics:

```text
request count
latency
error rate
status codes
message envelope size
media upload size
WebSocket connection count
call signaling latency
```

Avoid metrics that reveal message content.

---

# 157. API Tracing

Trace IDs:

```text
X-Request-ID
traceparent
```

may be used.

Tracing MUST exclude:

```text
Authorization
private content
cryptographic material
```

---

# 158. API Testing

Every endpoint MUST have:

### Functional tests

```text
valid request
invalid request
missing field
wrong type
wrong state
```

### Authorization tests

```text
unauthenticated
wrong user
wrong device
wrong connection
revoked device
```

### Security tests

```text
IDOR
injection
replay
rate limit bypass
token theft
mass assignment
CORS
CSRF
```

---

# 159. E2EE API Testing

Tests MUST verify:

```text
server receives ciphertext
server cannot decrypt
private key never leaves client
ciphertext integrity is preserved
duplicate delivery is handled
tampered ciphertext is rejected by clients
```

---

# 160. WebSocket Testing

Test:

```text
authentication
reconnection
duplicate events
out-of-order events
event authorization
event replay
missed events
cursor recovery
connection flooding
```

---

# 161. Media Testing

Test:

```text
unauthorized media access
expired URL
replayed URL
oversized upload
incorrect hash
partial upload
duplicate upload
malicious file
encrypted content integrity
deletion
```

---

# 162. Connection Testing

Test:

```text
A connects B
A attempts C
B attempts C
simultaneous A→B and A→C
simultaneous A→B and C→A
expired QR
reused QR
QR replay
disconnect/reconnect
```

The one-partner invariant MUST hold under concurrency.

---

# 163. Authentication Testing

Test:

```text
invalid credentials
expired token
revoked token
refresh reuse
session theft
device revocation
brute force
verification brute force
account enumeration
```

---

# 164. API Contract Testing

The API specification should be represented as an OpenAPI document:

```text
openapi.yaml
```

The generated API implementation SHOULD be contract-tested against the specification.

---

# 165. OpenAPI Requirements

The OpenAPI definition SHOULD document:

```text
paths
parameters
request schemas
response schemas
authentication
error schemas
pagination
rate-limit responses
webhook/event schemas where applicable
```

It MUST NOT include real production secrets or user data.

---

# 166. API Documentation

Developer documentation should include:

```text
authentication
getting started
API reference
E2EE envelope
device registration
message flow
media upload flow
WebSocket events
WebRTC signaling
errors
rate limits
security
versioning
```

---

# 167. API Deprecation

Deprecated endpoints SHOULD include:

```http
Deprecation: true
```

and documentation should provide a replacement.

Deprecated endpoints MUST NOT silently change security semantics.

---

# 168. Backward Compatibility

Clients should remain compatible with the current supported API version.

Cryptographic protocol compatibility MUST be handled separately from ordinary API compatibility.

---

# 169. Protocol Versioning

Encrypted envelopes SHOULD contain:

```json
{
  "protocol_version": 1
}
```

This permits future cryptographic protocol migration.

The backend should route based on protocol metadata without needing plaintext access.

---

# 170. Key Rotation API

Public-key rotation may use:

```http
POST /v1/crypto/rotate
```

The operation MUST preserve identity authenticity.

Private key generation should occur on-device.

---

# 171. Pre-Key Replenishment

The client MAY replenish one-time pre-keys:

```http
POST /v1/crypto/prekeys
```

The backend stores only public pre-key material.

---

# 172. Device Verification Events

When a new device is added:

```text
security.device_added
```

When revoked:

```text
security.device_revoked
```

When identity changes:

```text
security.identity_changed
```

These events SHOULD be visible to authorized account devices.

---

# 173. Compromised Device Handling

If a device is suspected compromised:

```text
revoke device
invalidate sessions
rotate relevant keys
notify other trusted devices
require re-verification
```

The exact cryptographic recovery mechanism is defined in `CRYPTOGRAPHY_SPEC.md`.

---

# 174. API Disaster Recovery

The API architecture SHOULD support:

```text
database failover
object-storage durability
Redis recovery
WebSocket reconnection
message synchronization
idempotent retries
```

Clients must not assume realtime connectivity is permanent.

---

# 175. Failure Behavior

When backend services fail:

```text
fail closed for authorization
preserve ciphertext
avoid data corruption
return safe error
allow retry
```

The backend MUST NOT bypass security checks to maintain availability.

---

# 176. Security Failure Example

If authorization service is unavailable:

```text
DO NOT:
allow request automatically

DO:
return temporary failure
```

---

# 177. Data Corruption

If encrypted payload integrity cannot be verified:

```text
reject payload
do not attempt unsafe recovery
do not modify ciphertext
log safe security event
```

---

# 178. API Deployment

Recommended architecture:

```text
Internet
   │
   ▼
CDN / WAF
   │
   ▼
API Gateway
   │
   ├───────────────┐
   ▼               ▼
Auth Service    Application Services
                    │
        ┌───────────┼───────────┐
        ▼           ▼           ▼
    PostgreSQL    Redis    Object Storage
```

---

# 179. Service Boundaries

Potential services:

```text
Auth Service
User Service
Device Service
Connection Service
Messaging Service
Media Service
Notification Service
Presence Service
Call Signaling Service
Security/Audit Service
```

A modular monolith may be used initially.

The API contract should remain independent of whether services are physically separated.

---

# 180. Recommended Initial Backend Architecture

For MVP:

```text
One modular backend
        │
        ├── Auth Module
        ├── User Module
        ├── Device Module
        ├── Connection Module
        ├── Crypto Metadata Module
        ├── Messaging Module
        ├── Media Module
        ├── Presence Module
        ├── Notification Module
        ├── Call Signaling Module
        └── Security Module
```

Do not introduce microservices solely for architectural appearance.

---

# 181. API Security Checklist

Before production:

* [ ] HTTPS everywhere
* [ ] WSS for realtime
* [ ] authentication implemented
* [ ] authorization implemented
* [ ] IDOR tests passed
* [ ] rate limits configured
* [ ] request size limits configured
* [ ] input validation implemented
* [ ] secrets removed from logs
* [ ] private content excluded from logs
* [ ] CORS restricted
* [ ] CSRF handled where applicable
* [ ] token rotation implemented
* [ ] device revocation implemented
* [ ] connection invariant enforced transactionally
* [ ] media authorization implemented
* [ ] E2EE message envelopes enforced
* [ ] private keys never uploaded
* [ ] push payloads minimized
* [ ] WebSocket authorization implemented
* [ ] WebRTC signaling authorization implemented
* [ ] OpenAPI specification validated
* [ ] security tests passed

---

# 182. Definition of Done

The API implementation is complete when:

### Authentication

* [ ] users can authenticate
* [ ] sessions can be revoked
* [ ] refresh tokens are protected
* [ ] devices are independently tracked

### Connection

* [ ] invitation works
* [ ] QR/link redemption works
* [ ] invitation expiration works
* [ ] one-partner invariant is transactionally enforced
* [ ] disconnect works

### E2EE

* [ ] public key registration works
* [ ] pre-key retrieval works
* [ ] encrypted messages are accepted
* [ ] plaintext messages are rejected
* [ ] private keys never reach server

### Messaging

* [ ] sending works
* [ ] delivery works
* [ ] read receipts work
* [ ] synchronization works
* [ ] duplicate requests are handled
* [ ] offline recovery works

### Media

* [ ] encrypted upload works
* [ ] encrypted download works
* [ ] authorization works
* [ ] expiration works
* [ ] deletion works

### Calls

* [ ] signaling works
* [ ] ICE exchange works
* [ ] TURN credentials work
* [ ] call authorization works
* [ ] call teardown works

### Security

* [ ] rate limiting works
* [ ] audit events work
* [ ] secrets are redacted
* [ ] logs contain no plaintext content
* [ ] security tests pass

---

# 183. API Contract Summary

The core Quepii API architecture is:

```text
                         CLIENT
                           │
                    Authentication
                           │
                           ▼
                     API Gateway
                           │
              ┌────────────┴────────────┐
              │                         │
          REST API                  WebSocket
              │                         │
              └────────────┬────────────┘
                           │
                    Application Layer
                           │
       ┌───────────┬───────┼───────┬───────────┐
       │           │       │       │           │
      Auth     Connection  Msg    Media       Calls
       │           │       │       │           │
       └───────────┴───────┼───────┴───────────┘
                           │
                 ┌─────────┼─────────┐
                 ▼         ▼         ▼
             PostgreSQL  Redis   Object Storage
                 │         │         │
                 └─────────┼─────────┘
                           │
                     CIPHERTEXT ONLY
```

---

# 184. Final API Principle

The Quepii API is a **secure transport and coordination layer**, not a trusted plaintext messaging server.

The intended trust model is:

```text
                 QUEPII CLIENT
                       │
             ┌─────────┴─────────┐
             │                   │
         Plaintext          Private Keys
             │                   │
             ▼                   │
          E2EE Layer             │
             │                   │
             ▼                   │
         Ciphertext              │
             │                   │
             ▼                   │
            TLS                  │
             │                   │
             ▼                   │
        QUEPII BACKEND           │
             │                   │
       ┌─────┴─────┐             │
       ▼           ▼             │
   Database     Storage           │
       │           │             │
       └─────┬─────┘             │
             │                   │
       Ciphertext only           │
                                 │
             ◄───────────────────┘
              Never uploaded
```

The API MUST preserve these boundaries.

**The backend should know enough to route and protect the system, but not enough to read the private conversations it is transporting.**
