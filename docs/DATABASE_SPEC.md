# DATABASE_SPEC.md

# Quepii Database Specification

**Document Version:** 1.0
**Status:** Normative
**Product:** Quepii
**Database:** PostgreSQL
**Cache / Ephemeral State:** Redis
**Object Storage:** S3-compatible / OCI Object Storage
**Primary API:** REST + WebSocket
**Encryption Model:** TLS + End-to-End Encryption
**Platforms:** Android, iOS, Web

---

# 1. Purpose

This document defines the database architecture and persistence model for Quepii.

It specifies:

* PostgreSQL architecture
* schema organization
* tables
* columns
* data types
* primary keys
* foreign keys
* indexes
* constraints
* uniqueness rules
* encryption boundaries
* retention
* deletion
* soft deletion
* hard deletion
* backups
* migrations
* audit records
* device management
* cryptographic public-key storage
* connections
* conversations
* messages
* media
* snaps
* calls
* notifications
* sessions
* security events
* rate-limit state
* privacy requirements
* database security
* integrity rules
* transaction requirements
* one-partner enforcement

The database MUST comply with:

```text
THREAT_MODEL.md
DATA_CLASSIFICATION.md
API_SPEC.md
CRYPTOGRAPHY_SPEC.md
```

---

# 2. Core Database Principle

The Quepii database is **not a plaintext messaging database**.

The intended model is:

```text
Client
   │
   │ plaintext
   ▼
E2EE encryption
   │
   ▼
ciphertext
   │
   │ TLS
   ▼
Backend
   │
   ├───────────────┐
   ▼               ▼
PostgreSQL      Object Storage
   │               │
ciphertext       ciphertext
```

The backend MUST NOT require plaintext private conversation content to operate the messaging system.

---

# 3. Database Technology

Primary database:

```text
PostgreSQL
```

Recommended version:

```text
PostgreSQL 16+
```

The exact production version may be upgraded according to the supported PostgreSQL lifecycle.

Required PostgreSQL capabilities include:

```text
UUID / UUID-like identifiers
JSONB
TIMESTAMPTZ
partial indexes
composite indexes
foreign keys
CHECK constraints
unique constraints
transactions
row-level locking
```

---

# 4. Database Architecture

Initial architecture:

```text
                    Application
                        │
                        ▼
                 Database Layer
                        │
                 ┌──────┴──────┐
                 │             │
             PostgreSQL       Redis
                 │
        ┌────────┼────────┐
        ▼        ▼        ▼
      Core     Crypto    Audit
```

PostgreSQL stores durable state.

Redis stores short-lived operational state.

Object storage stores encrypted media blobs.

---

# 5. Storage Responsibilities

| Storage               | Purpose                                  |
| --------------------- | ---------------------------------------- |
| PostgreSQL            | Durable application data                 |
| Redis                 | Presence, ephemeral state, rate limiting |
| Object Storage        | Encrypted media blobs                    |
| Client Secure Storage | Private cryptographic keys               |
| Client Database       | Local encrypted message/cache state      |

---

# 6. Data Classification

The database MUST respect:

```text
C0 = Public
C1 = Internal
C2 = Confidential
C3 = Private Metadata
C4 = Private Content
C5 = Cryptographic Secret
```

Important rules:

```text
C4 plaintext MUST NOT be stored on server.
C5 private keys MUST NOT be stored on server.
```

Ciphertext representing C4 content remains classified as private content.

---

# 7. What PostgreSQL May Store

PostgreSQL MAY store:

```text
user account metadata
device metadata
public cryptographic keys
connection state
conversation metadata
encrypted message envelopes
message delivery metadata
encrypted media metadata
encrypted object references
call metadata
notification tokens
security events
audit records
session metadata
```

---

# 8. What PostgreSQL MUST NOT Store

PostgreSQL MUST NOT store:

```text
message plaintext
voice-note plaintext
unencrypted images
unencrypted videos
unencrypted documents
raw biometric data
private identity keys
private session keys
message encryption keys
media encryption keys
passwords in plaintext
refresh tokens in plaintext where hashing is practical
```

---

# 9. What Object Storage Stores

Object storage stores:

```text
encrypted images
encrypted videos
encrypted audio
encrypted documents
encrypted stickers
encrypted snaps
```

The object store MUST NOT contain decryption keys.

---

# 10. What Redis Stores

Redis may store:

```text
presence
typing state
WebSocket session state
rate-limit counters
temporary upload state
short-lived call signaling state
temporary connection invitation state
```

Redis MUST NOT be used as a permanent private-message store.

Redis MUST NOT store:

```text
private keys
plaintext messages
plaintext media
long-lived authentication secrets
```

---

# 11. Identifier Strategy

Database identifiers SHOULD use UUIDv7 or another sortable, non-sequential identifier strategy.

Example:

```text
0199...
```

Application IDs may use prefixed identifiers:

```text
usr_...
dev_...
conn_...
conv_...
msg_...
med_...
call_...
sec_...
```

The prefix is an application-level convention.

---

# 12. UUID Recommendation

Preferred:

```sql
UUID
```

with UUIDv7 generation.

Benefits:

* globally unique
* difficult to enumerate
* sortable by creation time
* suitable for distributed systems

Database IDs MUST NOT expose predictable sequential IDs for security-sensitive resources.

---

# 13. Timestamp Standard

All database timestamps MUST use:

```sql
TIMESTAMPTZ
```

All timestamps are stored in UTC.

Example:

```text
2026-10-01T05:35:00Z
```

Client-local timezone is presentation metadata and should not be used for server-side ordering.

---

# 14. Naming Convention

Tables:

```text
snake_case
plural
```

Examples:

```text
users
devices
connections
messages
media_objects
```

Columns:

```text
snake_case
```

Examples:

```text
created_at
updated_at
device_id
```

---

# 15. Common Columns

Where applicable:

```text
id
created_at
updated_at
```

For soft-deletable resources:

```text
deleted_at
```

Example:

```sql
created_at TIMESTAMPTZ NOT NULL DEFAULT now()
```

---

# 16. Users Table

Table:

```text
users
```

Purpose:

Stores account-level identity and profile metadata.

---

## 16.1 Schema

```sql
CREATE TABLE users (
    id UUID PRIMARY KEY,

    email TEXT,
    phone_number TEXT,

    username TEXT,
    display_name TEXT,

    profile_media_id UUID,

    status TEXT NOT NULL DEFAULT 'active',

    email_verified_at TIMESTAMPTZ,
    phone_verified_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
```

---

# 17. User Status

Allowed values:

```text
active
suspended
pending_deletion
deleted
```

The application MUST validate allowed values.

Prefer PostgreSQL enums or CHECK constraints depending on migration strategy.

---

# 18. User Uniqueness

Potential unique indexes:

```sql
CREATE UNIQUE INDEX users_username_unique
ON users (LOWER(username))
WHERE deleted_at IS NULL;
```

Email and phone uniqueness depend on authentication requirements.

If normalized:

```text
email_normalized
phone_normalized
```

SHOULD be used for uniqueness.

---

# 19. User Privacy

The users table MUST NOT contain:

```text
biometric templates
fingerprints
Face ID data
device passcodes
private encryption keys
message content
```

Platform biometric APIs handle biometric verification.

---

# 20. User Profile Media

`profile_media_id` references:

```text
media_objects.id
```

The profile image itself should still be encrypted if the product treats profile images as private.

If a public profile image is intentionally public, it can be separately classified.

---

# 21. User Sessions

Table:

```text
sessions
```

Purpose:

Tracks authenticated application sessions.

---

## 21.1 Schema

```sql
CREATE TABLE sessions (
    id UUID PRIMARY KEY,

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    device_id UUID NOT NULL,

    refresh_token_hash TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_used_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,

    ip_hash TEXT,
    user_agent_hash TEXT
);
```

---

# 22. Refresh Tokens

Raw refresh tokens MUST NOT be stored where a secure hash representation can be used.

Store:

```text
refresh_token_hash
```

rather than:

```text
refresh_token
```

---

# 23. Session Indexes

```sql
CREATE INDEX sessions_user_idx
ON sessions(user_id);

CREATE INDEX sessions_device_idx
ON sessions(device_id);

CREATE INDEX sessions_active_idx
ON sessions(user_id, revoked_at, expires_at);
```

---

# 24. Devices Table

Table:

```text
devices
```

Purpose:

Represents an authenticated installation.

---

## 24.1 Schema

```sql
CREATE TABLE devices (
    id UUID PRIMARY KEY,

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    platform TEXT NOT NULL,

    app_version TEXT,
    os_version TEXT,

    device_name TEXT,

    identity_key_algorithm TEXT NOT NULL,
    identity_public_key BYTEA NOT NULL,

    verification_status TEXT NOT NULL DEFAULT 'unverified',

    status TEXT NOT NULL DEFAULT 'active',

    last_seen_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at TIMESTAMPTZ
);
```

---

# 25. Device Status

Allowed:

```text
active
revoked
```

---

# 26. Device Verification Status

Allowed:

```text
unverified
verified
changed
revoked
```

---

# 27. Device Public Keys

Only public cryptographic material may be stored.

Example:

```text
identity_public_key
```

Private identity keys remain on-device.

---

# 28. Device Indexes

```sql
CREATE INDEX devices_user_idx
ON devices(user_id);

CREATE INDEX devices_active_idx
ON devices(user_id, status);

CREATE UNIQUE INDEX devices_identity_key_unique
ON devices(identity_public_key);
```

The exact uniqueness rule may be adjusted depending on key rotation architecture.

---

# 29. Device Push Tokens

Table:

```text
device_push_tokens
```

Schema:

```sql
CREATE TABLE device_push_tokens (
    id UUID PRIMARY KEY,

    device_id UUID NOT NULL
        REFERENCES devices(id)
        ON DELETE CASCADE,

    provider TEXT NOT NULL,
    token TEXT NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at TIMESTAMPTZ,

    revoked_at TIMESTAMPTZ
);
```

---

# 30. Push Token Security

Push tokens are sensitive metadata.

They MUST NOT be included in application logs.

---

# 31. Connections Table

Table:

```text
connections
```

Purpose:

Represents the single partner relationship.

---

# 32. Connection Model

A connection consists of exactly two users.

Conceptually:

```text
user_a
   │
   │
connection
   │
   │
user_b
```

---

# 33. Connection Schema

```sql
CREATE TABLE connections (
    id UUID PRIMARY KEY,

    user_a_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE RESTRICT,

    user_b_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE RESTRICT,

    status TEXT NOT NULL DEFAULT 'connected',

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    disconnected_at TIMESTAMPTZ,

    CHECK (user_a_id <> user_b_id)
);
```

---

# 34. Canonical User Ordering

To avoid:

```text
A → B
B → A
```

being represented as two separate rows, user IDs MUST be canonicalized.

Application rule:

```text
user_a_id < user_b_id
```

---

# 35. Connection Constraint

The database SHOULD enforce canonical ordering:

```sql
CHECK (user_a_id < user_b_id)
```

---

# 36. One-Partner Invariant

The most important database invariant:

> A user can belong to at most one active connection.

A simple `UNIQUE(user_a_id)` and `UNIQUE(user_b_id)` is insufficient because a user can appear in either column.

Recommended design:

Create a separate membership table.

---

# 37. Connection Members

Table:

```text
connection_members
```

Schema:

```sql
CREATE TABLE connection_members (
    connection_id UUID NOT NULL
        REFERENCES connections(id)
        ON DELETE CASCADE,

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    PRIMARY KEY (connection_id, user_id)
);
```

---

# 38. Active Connection Membership

Recommended:

```sql
CREATE UNIQUE INDEX connection_members_one_active_connection
ON connection_members(user_id)
WHERE connection_id IN (
    SELECT id
    FROM connections
    WHERE status = 'connected'
);
```

Because PostgreSQL partial indexes cannot directly contain subqueries, the actual implementation SHOULD use one of:

```text
connection ownership columns
materialized relationship state
trigger-maintained active flag
exclusion/locking strategy
```

The final implementation MUST enforce the invariant transactionally.

---

# 39. Recommended Simpler Design

For initial implementation:

Add:

```text
active_connection_id
```

to `users`.

However, because both user records must be updated atomically, connection creation MUST use a transaction with row locks.

Preferred transaction:

```text
BEGIN

SELECT users A,B
FOR UPDATE

verify:
A.active_connection_id IS NULL
B.active_connection_id IS NULL

INSERT connection

UPDATE A
SET active_connection_id = connection_id

UPDATE B
SET active_connection_id = connection_id

COMMIT
```

This prevents race conditions.

---

# 40. Connection Invitations

Table:

```text
connection_invitations
```

Schema:

```sql
CREATE TABLE connection_invitations (
    id UUID PRIMARY KEY,

    creator_user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    token_hash TEXT NOT NULL,

    status TEXT NOT NULL DEFAULT 'active',

    expires_at TIMESTAMPTZ NOT NULL,
    redeemed_at TIMESTAMPTZ,

    redeemed_by_user_id UUID
        REFERENCES users(id)
        ON DELETE SET NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

# 41. Invitation Token Storage

Raw invitation tokens SHOULD NOT be stored.

Store:

```text
token_hash
```

The raw token exists only on the client side.

---

# 42. Invitation Status

Allowed:

```text
active
redeemed
expired
revoked
```

---

# 43. Invitation Indexes

```sql
CREATE UNIQUE INDEX connection_invitation_token_hash_idx
ON connection_invitations(token_hash);

CREATE INDEX connection_invitation_creator_idx
ON connection_invitations(creator_user_id);

CREATE INDEX connection_invitation_expiration_idx
ON connection_invitations(expires_at);
```

---

# 44. Conversations

Table:

```text
conversations
```

Quepii currently supports one private conversation per connection.

---

# 45. Conversation Schema

```sql
CREATE TABLE conversations (
    id UUID PRIMARY KEY,

    connection_id UUID NOT NULL
        REFERENCES connections(id)
        ON DELETE CASCADE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE(connection_id)
);
```

---

# 46. Why One Conversation Per Connection

This prevents unnecessary room/channel complexity.

The model becomes:

```text
User A
   │
Connection
   │
Conversation
   │
User B
```

Group conversations are outside the initial product model.

---

# 47. Messages

Table:

```text
messages
```

This is the central durable messaging table.

---

# 48. Message Schema

```sql
CREATE TABLE messages (
    id UUID PRIMARY KEY,

    conversation_id UUID NOT NULL
        REFERENCES conversations(id)
        ON DELETE CASCADE,

    sender_device_id UUID NOT NULL
        REFERENCES devices(id)
        ON DELETE RESTRICT,

    message_type TEXT NOT NULL,

    protocol_version INTEGER NOT NULL,

    ciphertext BYTEA NOT NULL,

    ciphertext_hash BYTEA,

    client_created_at TIMESTAMPTZ,

    server_received_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    expires_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    deleted_at TIMESTAMPTZ
);
```

---

# 49. Message Types

Possible values:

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

The actual private content remains inside encrypted ciphertext.

---

# 50. Message Ciphertext

`ciphertext` is C4 data.

Even though the server cannot decrypt it, it remains private content.

---

# 51. Ciphertext Hash

Optional:

```text
ciphertext_hash
```

May use SHA-256 or another integrity hash as defined by the cryptographic specification.

The hash is not a replacement for AEAD authentication.

---

# 52. Message Sender Validation

The backend MUST verify that:

```text
sender_device_id
```

belongs to the authenticated user.

A client MUST NOT be able to impersonate another device by submitting its ID.

---

# 53. Message Indexes

```sql
CREATE INDEX messages_conversation_created_idx
ON messages(conversation_id, server_received_at DESC, id DESC);

CREATE INDEX messages_sender_idx
ON messages(sender_device_id);

CREATE INDEX messages_expiration_idx
ON messages(expires_at)
WHERE expires_at IS NOT NULL;
```

---

# 54. Message Idempotency

Table:

```text
message_idempotency
```

or a unique client-generated message ID can be used.

If `messages.id` is client-generated and globally unique, duplicate creation naturally becomes an integrity conflict.

---

# 55. Message Delivery

Table:

```text
message_delivery
```

Schema:

```sql
CREATE TABLE message_delivery (
    message_id UUID NOT NULL
        REFERENCES messages(id)
        ON DELETE CASCADE,

    device_id UUID NOT NULL
        REFERENCES devices(id)
        ON DELETE CASCADE,

    status TEXT NOT NULL,

    delivered_at TIMESTAMPTZ,
    read_at TIMESTAMPTZ,

    PRIMARY KEY (message_id, device_id)
);
```

---

# 56. Delivery Status

Allowed:

```text
pending
delivered
read
failed
```

State transitions should generally be monotonic.

---

# 57. Delivery Indexes

```sql
CREATE INDEX message_delivery_device_idx
ON message_delivery(device_id, status);

CREATE INDEX message_delivery_message_idx
ON message_delivery(message_id);
```

---

# 58. Message Deletion

The system should distinguish:

```text
local deletion
server deletion
recipient deletion
expiration
```

Do not represent all deletion semantics with a single flag if the product requires different behavior.

---

# 59. Message Tombstones

If synchronization requires knowledge that a message existed and was deleted, use:

```text
deleted_at
```

or a tombstone table.

A tombstone may contain:

```text
message_id
conversation_id
deleted_at
deletion_reason
```

but MUST NOT contain plaintext content.

---

# 60. Media Objects

Table:

```text
media_objects
```

Purpose:

Stores metadata for encrypted object-storage blobs.

---

# 61. Media Schema

```sql
CREATE TABLE media_objects (
    id UUID PRIMARY KEY,

    owner_user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    object_key TEXT NOT NULL,

    media_type TEXT,
    encrypted_size BIGINT NOT NULL,

    ciphertext_hash BYTEA,

    storage_provider TEXT NOT NULL,

    status TEXT NOT NULL DEFAULT 'pending',

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ,

    expires_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ
);
```

---

# 62. Object Key

Example:

```text
media/2026/10/01/0199.../0199...
```

Object keys MUST NOT contain:

```text
email
phone number
message plaintext
private key
```

---

# 63. Media Status

Allowed:

```text
pending
uploading
ready
failed
expired
deleted
```

---

# 64. Media Indexes

```sql
CREATE UNIQUE INDEX media_object_key_unique
ON media_objects(object_key);

CREATE INDEX media_owner_idx
ON media_objects(owner_user_id);

CREATE INDEX media_expiration_idx
ON media_objects(expires_at)
WHERE expires_at IS NOT NULL;
```

---

# 65. Media Message Association

A message may reference encrypted media metadata.

Table:

```text
message_media
```

Schema:

```sql
CREATE TABLE message_media (
    message_id UUID PRIMARY KEY
        REFERENCES messages(id)
        ON DELETE CASCADE,

    media_id UUID NOT NULL
        REFERENCES media_objects(id)
        ON DELETE RESTRICT
);
```

---

# 66. Media Key

The media encryption key MUST NOT be stored as plaintext in `media_objects`.

The media key belongs inside the E2EE message payload.

---

# 67. Voice Notes

Voice notes use the same media model.

No separate plaintext audio table is required.

Optional metadata:

```text
duration_ms
waveform_ciphertext
```

If waveform data is derived from plaintext audio and reveals content characteristics, it must also be treated as private.

---

# 68. Snaps

Table:

```text
snaps
```

Schema:

```sql
CREATE TABLE snaps (
    id UUID PRIMARY KEY,

    conversation_id UUID NOT NULL
        REFERENCES conversations(id)
        ON DELETE CASCADE,

    sender_device_id UUID NOT NULL
        REFERENCES devices(id)
        ON DELETE RESTRICT,

    media_id UUID NOT NULL
        REFERENCES media_objects(id)
        ON DELETE RESTRICT,

    expires_at TIMESTAMPTZ NOT NULL,

    opened_at TIMESTAMPTZ,

    status TEXT NOT NULL DEFAULT 'pending',

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

# 69. Snap Status

```text
pending
delivered
opened
expired
deleted
```

---

# 70. Snap Expiration

Expiration should be enforced by:

```text
database query constraints
background cleanup job
object-storage lifecycle policy
client-side deletion
```

Multiple layers should be used.

---

# 71. Snap Limitation

Expiration cannot guarantee that:

```text
screenshots
screen recordings
external cameras
manual copying
```

did not occur.

The database MUST NOT claim otherwise.

---

# 72. Stickers

For built-in stickers:

```text
sticker_packs
stickers
```

---

# 73. Sticker Packs

```sql
CREATE TABLE sticker_packs (
    id UUID PRIMARY KEY,

    name TEXT NOT NULL,
    version INTEGER NOT NULL,

    status TEXT NOT NULL DEFAULT 'active',

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

# 74. Stickers

```sql
CREATE TABLE stickers (
    id UUID PRIMARY KEY,

    pack_id UUID NOT NULL
        REFERENCES sticker_packs(id)
        ON DELETE CASCADE,

    asset_url TEXT NOT NULL,
    sort_order INTEGER NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

Public sticker assets may be stored without E2EE if they are genuinely public product assets.

---

# 75. Reactions

Reactions may be represented as encrypted message content or metadata.

If reactions are privacy-sensitive, they SHOULD be inside the E2EE message protocol.

If server-readable reactions are intentionally supported, they must be classified and documented separately.

---

# 76. Calls

Table:

```text
calls
```

Purpose:

Stores minimal call lifecycle metadata.

---

# 77. Calls Schema

```sql
CREATE TABLE calls (
    id UUID PRIMARY KEY,

    conversation_id UUID NOT NULL
        REFERENCES conversations(id)
        ON DELETE CASCADE,

    initiated_by_device_id UUID NOT NULL
        REFERENCES devices(id)
        ON DELETE RESTRICT,

    call_type TEXT NOT NULL,

    status TEXT NOT NULL DEFAULT 'ringing',

    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

# 78. Call Types

```text
audio
video
```

---

# 79. Call Status

```text
ringing
connecting
active
ended
rejected
missed
failed
```

---

# 80. Call Signaling

WebRTC SDP and ICE candidates may be stored temporarily or transmitted through WebSocket.

Prefer ephemeral storage.

Do not retain signaling payloads longer than necessary.

---

# 81. TURN Credentials

TURN credentials SHOULD NOT be permanently stored in PostgreSQL.

Generate short-lived credentials or use an appropriate credential service.

---

# 82. Call Metadata

The database may store:

```text
call ID
conversation
initiating device
call type
status
start time
end time
```

Avoid storing:

```text
audio
video
call recording
raw media
```

unless the product explicitly adds recording functionality.

---

# 83. Presence

Presence SHOULD primarily live in Redis.

Possible states:

```text
online
away
offline
```

Persistent PostgreSQL presence history SHOULD NOT be collected unless explicitly required.

---

# 84. Typing State

Typing indicators MUST be ephemeral.

Recommended:

```text
Redis
TTL
WebSocket
```

No permanent PostgreSQL table is necessary.

---

# 85. Notification Preferences

Table:

```text
notification_preferences
```

Schema:

```sql
CREATE TABLE notification_preferences (
    user_id UUID PRIMARY KEY
        REFERENCES users(id)
        ON DELETE CASCADE,

    message_notifications BOOLEAN NOT NULL DEFAULT true,
    call_notifications BOOLEAN NOT NULL DEFAULT true,
    show_message_preview BOOLEAN NOT NULL DEFAULT false,

    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

# 86. Privacy Settings

Table:

```text
privacy_settings
```

Schema:

```sql
CREATE TABLE privacy_settings (
    user_id UUID PRIMARY KEY
        REFERENCES users(id)
        ON DELETE CASCADE,

    show_online_status BOOLEAN NOT NULL DEFAULT true,
    show_read_receipts BOOLEAN NOT NULL DEFAULT true,
    show_typing_indicator BOOLEAN NOT NULL DEFAULT true,

    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

# 87. Security Settings

Table:

```text
security_settings
```

Potential fields:

```sql
CREATE TABLE security_settings (
    user_id UUID PRIMARY KEY
        REFERENCES users(id)
        ON DELETE CASCADE,

    app_lock_enabled BOOLEAN NOT NULL DEFAULT false,
    lock_timeout_seconds INTEGER,

    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

The actual biometric credential remains in the platform secure store.

---

# 88. Biometric Data

The database MUST NOT store:

```text
fingerprint
face template
iris template
biometric image
Face ID secret
Android biometric secret
```

The app should ask the operating system to perform biometric authentication.

---

# 89. Security Events

Table:

```text
security_events
```

Schema:

```sql
CREATE TABLE security_events (
    id UUID PRIMARY KEY,

    user_id UUID
        REFERENCES users(id)
        ON DELETE SET NULL,

    device_id UUID
        REFERENCES devices(id)
        ON DELETE SET NULL,

    event_type TEXT NOT NULL,

    severity TEXT NOT NULL DEFAULT 'info',

    metadata JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

# 90. Security Event Metadata

Metadata MUST be allowlisted.

Do not allow arbitrary request bodies to be stored as security metadata.

Forbidden:

```text
passwords
tokens
message plaintext
private keys
media keys
```

---

# 91. Audit Logs

Table:

```text
audit_events
```

Schema:

```sql
CREATE TABLE audit_events (
    id UUID PRIMARY KEY,

    actor_user_id UUID,
    actor_device_id UUID,

    event_type TEXT NOT NULL,

    resource_type TEXT,
    resource_id UUID,

    metadata JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

# 92. Audit Data Retention

Audit logs should have defined retention periods based on security requirements.

They MUST NOT become a hidden source of private conversation content.

---

# 93. Data Deletion Requests

Table:

```text
deletion_jobs
```

Schema:

```sql
CREATE TABLE deletion_jobs (
    id UUID PRIMARY KEY,

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    status TEXT NOT NULL DEFAULT 'pending',

    requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,

    error_code TEXT
);
```

---

# 94. Deletion Job States

```text
pending
processing
completed
failed
cancelled
```

---

# 95. Account Deletion

Account deletion must cover:

```text
users
sessions
devices
connection state
messages
delivery state
media metadata
object storage
notification tokens
security metadata where legally/operationally appropriate
caches
```

Backups follow the documented backup-retention lifecycle.

---

# 96. Soft Delete vs Hard Delete

Soft deletion is appropriate where:

```text
auditability
recovery
referential integrity
security investigation
```

requires it.

Hard deletion is required where:

```text
privacy policy
legal requirements
data minimization
```

requires actual removal.

---

# 97. Deleted Users

For deleted users:

```text
PII should be removed or anonymized where appropriate.
```

Do not retain unnecessary:

```text
email
phone
profile
device identifiers
```

indefinitely.

---

# 98. Conversation Deletion

Deleting a conversation should follow explicit product semantics.

Potential model:

```text
user deletes local history
        ≠
server deletes recipient history
```

The API and database must not conflate these operations.

---

# 99. Foreign-Key Strategy

Use foreign keys for durable relationships.

Examples:

```text
devices → users
connections → users
conversations → connections
messages → conversations
messages → devices
media → users
snaps → conversations
calls → conversations
```

---

# 100. ON DELETE Strategy

Use deliberately.

Typical:

```text
user → sessions
CASCADE

user → devices
CASCADE

connection → conversation
CASCADE

conversation → messages
CASCADE
```

For security/audit records:

```text
SET NULL
```

may be more appropriate.

Do not blindly use `CASCADE` everywhere.

---

# 101. Referential Integrity

Application-level checks MUST NOT replace database foreign keys for critical relationships.

---

# 102. Transactions

Transactions are mandatory for multi-step security-sensitive operations.

Examples:

```text
connection creation
connection disconnect
device revocation
message acceptance
message delivery updates
account deletion state transition
```

---

# 103. Connection Creation Transaction

Recommended:

```sql
BEGIN;

SELECT id, active_connection_id
FROM users
WHERE id IN (:user_a, :user_b)
FOR UPDATE;

-- verify both are eligible

INSERT INTO connections (...);

UPDATE users
SET active_connection_id = :connection_id
WHERE id IN (:user_a, :user_b);

INSERT INTO connection_members (...);

COMMIT;
```

This is required to prevent concurrent connection races.

---

# 104. Isolation Level

Default PostgreSQL isolation:

```text
READ COMMITTED
```

is sufficient for many operations.

For especially sensitive invariants, use:

```text
SELECT ... FOR UPDATE
```

or a stronger transaction isolation level where justified.

---

# 105. Optimistic Concurrency

Resources with frequent concurrent updates may use:

```text
version INTEGER
```

Example:

```text
user version
connection version
settings version
```

The API can reject stale writes.

---

# 106. Database Constraints

Important constraints include:

```text
NOT NULL
CHECK
UNIQUE
FOREIGN KEY
PRIMARY KEY
```

Business invariants that cannot be represented directly should be enforced transactionally.

---

# 107. JSONB Usage

JSONB may be used for:

```text
security event metadata
audit metadata
configuration metadata
provider-specific metadata
```

Do NOT use JSONB as an excuse to avoid proper schema design.

Private content should not be stored as arbitrary JSONB plaintext.

---

# 108. JSONB Security

Do not accept arbitrary client JSON directly into database JSONB fields.

Use explicit schema validation.

---

# 109. Encryption at Rest

PostgreSQL storage MUST use encryption at rest through the infrastructure/provider.

However:

> Encryption at rest does not replace application-layer E2EE.

---

# 110. Database Encryption

Infrastructure should provide:

```text
encrypted disks
encrypted database backups
encrypted replication
encrypted snapshots
```

Encryption keys must be managed separately from database contents.

---

# 111. Database Credentials

Applications MUST NOT hardcode database credentials.

Use:

```text
secret manager
environment-injected secrets
cloud workload identity
```

where appropriate.

---

# 112. Database Roles

Separate roles should exist for:

```text
application
migration
read-only analytics
backup
administration
```

The application role should have only required permissions.

---

# 113. Application Database Role

The application role SHOULD NOT have:

```text
DROP DATABASE
CREATE ROLE
ALTER SYSTEM
superuser
```

permissions.

---

# 114. Migration Role

Schema migrations should run using a separate controlled role.

Production migrations require:

```text
versioned migration
review
backup/rollback consideration
deployment coordination
```

---

# 115. Row-Level Security

PostgreSQL Row-Level Security may be used as defense in depth.

However:

> RLS must not replace application authorization.

---

# 116. Database Connection Pooling

Use a controlled connection pool.

Recommended starting range should be determined by:

```text
CPU
PostgreSQL max_connections
application replicas
query latency
traffic
```

Do not blindly configure a large pool.

---

# 117. Query Timeout

Production database connections SHOULD use statement and transaction timeouts.

Example conceptual settings:

```text
statement_timeout
lock_timeout
idle_in_transaction_session_timeout
```

Exact values depend on workload.

---

# 118. Indexing Principle

Indexes should support actual query patterns.

Do not index every column.

Every additional index increases:

```text
storage
write cost
vacuum cost
migration complexity
```

---

# 119. Core Indexes

Required or expected:

```text
users(username)
users(email)
devices(user_id)
sessions(user_id)
connections(user_id)
conversations(connection_id)
messages(conversation_id, created_at)
message_delivery(device_id)
media_objects(owner_user_id)
snaps(conversation_id, expires_at)
calls(conversation_id)
security_events(user_id, created_at)
audit_events(actor_user_id, created_at)
```

Exact indexes must be validated against query plans.

---

# 120. Partial Indexes

Use partial indexes for active resources.

Example:

```sql
CREATE INDEX sessions_active_idx
ON sessions(user_id, expires_at)
WHERE revoked_at IS NULL;
```

---

# 121. Message Partitioning

Initial implementation does not necessarily need partitioning.

If message volume becomes large, consider partitioning by:

```text
created_at
conversation_id hash
```

The decision must be based on real workload.

---

# 122. Message Retention

Message retention must follow product policy.

Possible:

```text
indefinite
user-controlled deletion
time-limited
```

The database must support the chosen policy without requiring plaintext access.

---

# 123. Expiring Data

Data that naturally expires:

```text
connection invitations
snap metadata
temporary upload sessions
call signaling
sessions
verification challenges
```

should have explicit expiration timestamps.

---

# 124. Cleanup Jobs

Background workers should periodically clean:

```text
expired invitations
expired sessions
expired snaps
expired media
old signaling state
revoked push tokens
temporary upload state
```

---

# 125. PostgreSQL Vacuum

Production database operations MUST monitor:

```text
autovacuum
dead tuples
bloat
table growth
index growth
```

---

# 126. Database Backups

Backups MUST be encrypted.

Backup access MUST be tightly restricted.

Backups inherit the classification of their source data.

---

# 127. Backup Retention

Define:

```text
daily retention
weekly retention
monthly retention
disaster recovery retention
```

based on business and legal requirements.

Do not retain data indefinitely without justification.

---

# 128. Backup Testing

Backups are not considered valid until restoration has been tested.

Regularly perform:

```text
restore test
integrity verification
application recovery test
credential verification
```

---

# 129. Point-in-Time Recovery

Production PostgreSQL SHOULD support:

```text
WAL archiving
point-in-time recovery
```

where operational requirements justify it.

---

# 130. Backup Security

Backups MUST NOT be accessible using ordinary application credentials.

---

# 131. Database Replication

Possible architecture:

```text
Primary
   │
   ├── synchronous/asynchronous replica
   │
   └── backup/archive
```

Replication traffic MUST be encrypted.

---

# 132. Read Replicas

Read replicas may be introduced when necessary.

Security-sensitive authorization queries should not depend on stale replicas if stale data could produce an authorization error.

---

# 133. Cache Consistency

Redis is not authoritative for durable state.

PostgreSQL remains the source of truth for:

```text
users
devices
connections
messages
media metadata
security state
```

---

# 134. Redis Failure

If Redis fails:

```text
presence may degrade
WebSocket coordination may degrade
rate limiting may temporarily degrade
```

but durable messages MUST remain safe in PostgreSQL.

Security controls should fail safely.

---

# 135. Database Observability

Monitor:

```text
query latency
slow queries
connection count
locks
deadlocks
CPU
memory
storage
replication lag
WAL growth
autovacuum
table bloat
index bloat
backup status
```

---

# 136. Sensitive Observability

Do not collect:

```text
message plaintext
media plaintext
private keys
authentication secrets
```

as database observability data.

---

# 137. Database Audit

Database administrative operations SHOULD be auditable.

Track:

```text
administrator
operation
timestamp
target
result
```

Do not capture private data unnecessarily.

---

# 138. Production Access

Production database access should be:

```text
least privilege
authenticated
time-limited where possible
audited
restricted by network
```

Direct public database access MUST NOT be permitted.

---

# 139. Database Network

Recommended:

```text
Internet
   │
   ▼
API
   │
   ▼
Private Network
   │
   ▼
PostgreSQL
```

PostgreSQL should not be exposed directly to the public Internet.

---

# 140. TLS to Database

Application-to-database traffic SHOULD use TLS.

Certificate verification MUST be enabled.

---

# 141. SQL Injection

All database queries MUST use:

```text
parameterized queries
```

or safe ORM/query-builder abstractions.

Never concatenate untrusted strings into SQL.

---

# 142. Sensitive Search

Avoid searchable plaintext fields for private data.

For authentication identifiers where exact lookup is required, use normalized or appropriately protected values.

---

# 143. Search Architecture

Quepii should not build a server-side full-text search engine over decrypted private messages.

Message search SHOULD occur locally on the user's device.

---

# 144. Local Message Database

The mobile/web client may maintain a local database containing decrypted content.

It MUST be protected according to platform capabilities.

Examples:

```text
Android encrypted local storage
iOS protected storage
Web encrypted local database
```

The server database and client database have different trust models.

---

# 145. Local Database Keys

Local database encryption keys MUST be protected using:

```text
Android Keystore
iOS Keychain / Secure Enclave where appropriate
Web Crypto / secure browser storage architecture
```

The exact mechanism belongs to the cryptography specification.

---

# 146. No Server Private-Key Backup

The server MUST NOT silently back up client private keys.

If account recovery requires key backup, it must be a separate explicitly designed, strongly protected recovery mechanism.

---

# 147. Cryptographic Public-Key Tables

A more normalized implementation may use:

```text
identity_keys
signed_prekeys
one_time_prekeys
```

---

# 148. Identity Keys

Table:

```text
identity_keys
```

Example:

```sql
CREATE TABLE identity_keys (
    id UUID PRIMARY KEY,

    device_id UUID NOT NULL
        REFERENCES devices(id)
        ON DELETE CASCADE,

    algorithm TEXT NOT NULL,
    public_key BYTEA NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    retired_at TIMESTAMPTZ
);
```

---

# 149. Signed Prekeys

Table:

```text
signed_prekeys
```

Schema:

```sql
CREATE TABLE signed_prekeys (
    id UUID PRIMARY KEY,

    device_id UUID NOT NULL
        REFERENCES devices(id)
        ON DELETE CASCADE,

    key_id BIGINT NOT NULL,

    public_key BYTEA NOT NULL,
    signature BYTEA NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ,
    retired_at TIMESTAMPTZ
);
```

---

# 150. One-Time Prekeys

Table:

```text
one_time_prekeys
```

Schema:

```sql
CREATE TABLE one_time_prekeys (
    id UUID PRIMARY KEY,

    device_id UUID NOT NULL
        REFERENCES devices(id)
        ON DELETE CASCADE,

    key_id BIGINT NOT NULL,
    public_key BYTEA NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    consumed_at TIMESTAMPTZ
);
```

---

# 151. One-Time Prekey Consumption

Consumption MUST be atomic.

Example:

```sql
UPDATE one_time_prekeys
SET consumed_at = now()
WHERE device_id = :device_id
  AND consumed_at IS NULL
RETURNING *;
```

Only one client should successfully consume a specific prekey.

---

# 152. Cryptographic Session Metadata

If the protocol requires server-visible session metadata, keep it minimal.

The server MUST NOT store:

```text
session secrets
message keys
ratchet secrets
private identity keys
```

---

# 153. Cryptographic Versioning

Public-key records SHOULD contain protocol/version metadata:

```text
protocol_version
algorithm
```

The backend must support controlled migration.

---

# 154. Algorithm Agility

Database records should not hard-code assumptions such as:

```text
AES-GCM forever
```

Instead store:

```text
algorithm identifier
protocol version
```

where required by the cryptographic protocol.

---

# 155. Database and E2EE

The database should be able to operate without knowing:

```text
who said what
message text
media content
voice content
```

It may know:

```text
sender device
recipient/conversation
message size
message type
delivery state
timestamps
```

subject to privacy policy.

---

# 156. Metadata Minimization

Even metadata can reveal relationships.

Therefore:

```text
collect minimum
retain minimum
index minimum
log minimum
```

---

# 157. Relationship Privacy

The existence of:

```text
user A ↔ user B
```

is itself potentially sensitive.

Access to connection metadata MUST be restricted.

---

# 158. Conversation Privacy

A user MUST only be able to query conversations belonging to their active connection.

---

# 159. Device Privacy

A user may view their own device list.

A user MUST NOT enumerate arbitrary users' devices.

---

# 160. Account Enumeration

Authentication and connection APIs should avoid unnecessarily revealing whether another account exists.

---

# 161. Data Export

If users can export their data, exports may contain:

```text
profile metadata
connection metadata
message ciphertext
media ciphertext
device metadata
```

Export files must be treated as sensitive.

Plaintext export should only occur locally after decryption.

---

# 162. Analytics

Do not store:

```text
message content
message embeddings
private-media embeddings
voice transcripts
```

for analytics unless the user explicitly opts into a separately defined feature.

---

# 163. AI Features

If Quepii later adds AI functionality, private message content MUST NOT automatically be sent to an external AI provider.

Any AI feature requiring plaintext must have:

```text
explicit product definition
user consent where required
clear data flow
security review
retention policy
third-party processing policy
```

---

# 164. Database Security Invariants

## INV-DB-001

Private message plaintext is never stored in PostgreSQL.

## INV-DB-002

Private media plaintext is never stored in PostgreSQL.

## INV-DB-003

Private cryptographic keys are never stored in PostgreSQL.

## INV-DB-004

Every message belongs to exactly one conversation.

## INV-DB-005

Every conversation belongs to exactly one connection.

## INV-DB-006

Every active connection contains exactly two users.

## INV-DB-007

A user cannot belong to multiple active connections.

## INV-DB-008

A revoked device cannot create new authorized sessions.

## INV-DB-009

Expired credentials cannot authorize protected operations.

## INV-DB-010

Media objects do not contain decryption keys.

## INV-DB-011

Redis is not the source of truth for durable messages.

## INV-DB-012

Backups inherit the classification of their source data.

---

# 165. Database Threats

The database design must account for:

```text
SQL injection
stolen credentials
database dump
backup theft
insider access
privilege escalation
IDOR
race conditions
data leakage
metadata correlation
snapshot leakage
replication leakage
log leakage
```

---

# 166. Database Compromise Model

If an attacker obtains a PostgreSQL dump, the intended result is:

```text
account metadata exposed
connection metadata potentially exposed
encrypted message ciphertext exposed
encrypted media metadata exposed
```

but:

```text
message plaintext
media plaintext
private cryptographic keys
```

should remain unavailable from the database alone.

---

# 167. Object Storage Compromise Model

If encrypted object storage is compromised:

```text
encrypted media blobs
object metadata
```

may be exposed.

Decryption keys remain on the client/E2EE layer.

---

# 168. Redis Compromise Model

Redis compromise should expose primarily:

```text
presence
temporary state
rate-limit counters
ephemeral signaling
```

It must not expose:

```text
private keys
message plaintext
permanent message history
```

---

# 169. Migration Strategy

All schema changes MUST use versioned migrations.

Example:

```text
001_initial_schema.sql
002_add_devices.sql
003_add_connections.sql
004_add_messages.sql
```

Never manually modify production schema without a migration record.

---

# 170. Migration Requirements

Each migration should be:

```text
reviewed
versioned
repeatable in a new environment
tested
observable
```

---

# 171. Backward-Compatible Migrations

For zero/low-downtime deployment:

```text
1. Add new column
2. Deploy compatible application
3. Backfill
4. Switch reads
5. Switch writes
6. Remove old column later
```

Avoid destructive changes in the same deployment as application code that still depends on the old schema.

---

# 172. Migration Rollback

Every migration should have a rollback strategy where practical.

For destructive operations:

```text
backup
validation
staged deployment
explicit approval
```

are required.

---

# 173. Seed Data

Production seed data MUST be minimal.

Development seed data MUST NOT contain real user conversations.

Use synthetic users and synthetic encrypted payloads.

---

# 174. Development Environment

Development database may contain:

```text
fake users
fake connections
fake encrypted messages
fake media references
```

It MUST NOT contain production private conversations.

---

# 175. Staging Environment

Staging MUST use:

```text
synthetic data
sanitized data
```

Never copy production message plaintext into staging.

---

# 176. Test Database

Tests should create isolated databases or schemas.

Test fixtures should never include:

```text
real passwords
real tokens
real phone numbers
real private messages
```

---

# 177. Database Testing

Required tests:

```text
constraint tests
foreign-key tests
transaction tests
race-condition tests
migration tests
backup restore tests
authorization tests
data deletion tests
retention tests
```

---

# 178. Concurrency Testing

Especially test:

```text
A connects B
A connects C
B connects C
```

simultaneously.

The final database state MUST never allow:

```text
A-B
A-C
```

as active relationships simultaneously.

---

# 179. Deadlock Testing

Concurrent operations should be tested for:

```text
deadlocks
lock timeouts
retry behavior
```

Use deterministic lock ordering.

---

# 180. Database Connection Ordering

When locking multiple user rows:

```text
lock smaller user ID first
then larger user ID
```

This reduces deadlock risk.

---

# 181. Data Integrity Checks

Periodic integrity jobs may verify:

```text
every conversation has a connection
every active connection has exactly two members
every message belongs to a conversation
every media reference exists
no active device belongs to deleted user
```

---

# 182. Orphan Detection

Periodic jobs should detect:

```text
orphaned media
orphaned messages
orphaned devices
unfinished uploads
expired sessions
```

Cleanup must be safe and idempotent.

---

# 183. Object Storage Reconciliation

A reconciliation job may compare:

```text
database media metadata
```

against:

```text
object storage objects
```

without decrypting the objects.

---

# 184. Database Performance Targets

Initial targets:

```text
simple authenticated API query: <100 ms typical
message persistence: <100 ms typical
conversation history query: <200 ms typical
connection creation: <200 ms typical
```

These are engineering targets, not guarantees.

Measure p50/p95/p99.

---

# 185. Database Scaling

Scale in stages:

```text
Stage 1
single PostgreSQL primary

Stage 2
optimized indexes + connection pooling

Stage 3
read replicas

Stage 4
partitioning

Stage 5
horizontal/sharded architecture if actually required
```

Do not prematurely shard the database.

---

# 186. PostgreSQL Extensions

Potential extensions:

```text
pgcrypto
uuid-ossp
pg_stat_statements
```

Only install extensions that are actually required and approved.

Prefer application-side UUID generation if using UUIDv7 libraries.

---

# 187. Encryption Functions

PostgreSQL encryption functions MUST NOT become the primary E2EE mechanism.

Private content encryption belongs on the client.

---

# 188. Secrets in Database

No application secrets should be stored in plaintext database fields unless there is a specific, reviewed requirement.

If a secret must be stored:

```text
encrypt/hash appropriately
restrict access
audit access
define rotation
```

---

# 189. Password Storage

If password authentication is used, passwords MUST be stored only as strong password hashes using a modern password hashing algorithm such as:

```text
Argon2id
```

Never use:

```text
MD5
SHA-1
plain SHA-256
plaintext
```

for password storage.

---

# 190. User Email / Phone Protection

Authentication identifiers may require additional protection depending on product requirements.

At minimum:

```text
normalized
access-controlled
not logged unnecessarily
```

---

# 191. Database Privacy Review

Every new column MUST answer:

```text
Why is this data needed?
Who needs it?
Where is it stored?
How long is it retained?
Can it stay on-device?
Does it reveal relationship metadata?
Does it need an index?
Does it need encryption?
```

---

# 192. New Table Review

Before adding a table:

```text
1. Define purpose
2. Define classification
3. Define owner
4. Define retention
5. Define access policy
6. Define indexes
7. Define deletion behavior
8. Define backup implications
9. Define threat model
10. Add migration
```

---

# 193. Production Database Checklist

## Infrastructure

* [ ] PostgreSQL private network
* [ ] TLS enabled
* [ ] encryption at rest enabled
* [ ] backups encrypted
* [ ] PITR configured where required
* [ ] restore tested
* [ ] monitoring enabled

## Access

* [ ] least-privilege roles
* [ ] no public database access
* [ ] production access audited
* [ ] credentials managed securely

## Application

* [ ] parameterized queries
* [ ] authorization checks
* [ ] transaction boundaries
* [ ] race-condition handling
* [ ] connection pooling
* [ ] statement timeouts

## Privacy

* [ ] no plaintext messages
* [ ] no plaintext media
* [ ] no private keys
* [ ] no raw biometrics
* [ ] logs sanitized
* [ ] staging sanitized

## Integrity

* [ ] foreign keys
* [ ] unique constraints
* [ ] CHECK constraints
* [ ] active connection invariant
* [ ] message ownership checks
* [ ] media ownership checks

---

# 194. Recommended Initial Schema

The initial production schema should contain approximately:

```text
users
sessions
devices
device_push_tokens

connections
connection_members
connection_invitations
conversations

messages
message_delivery

media_objects
message_media
snaps

sticker_packs
stickers

calls

notification_preferences
privacy_settings
security_settings

identity_keys
signed_prekeys
one_time_prekeys

security_events
audit_events

deletion_jobs
```

---

# 195. Entity Relationship Overview

```text
users
 │
 ├───────────────┐
 │               │
 ▼               ▼
devices       sessions
 │
 ├── identity_keys
 ├── signed_prekeys
 ├── one_time_prekeys
 └── push_tokens
 │
 ▼
connections
 │
 ├───────────────┐
 │               │
 ▼               ▼
user A          user B
 │
 ▼
conversation
 │
 ├───────────────┐
 │               │
 ▼               ▼
messages       calls
 │
 ├───────────────┐
 │               │
 ▼               ▼
delivery      message_media
                 │
                 ▼
             media_objects
                 │
                 ▼
           Object Storage
```

---

# 196. Simplified Relationship Diagram

```text
┌──────────────┐
│    users     │
└──────┬───────┘
       │
       │ 1:N
       ▼
┌──────────────┐
│   devices    │
└──────────────┘

       users
         │
         │ 1:1 active
         ▼
┌──────────────────┐
│   connections    │
└────────┬─────────┘
         │
         │ 1:1
         ▼
┌──────────────────┐
│  conversations   │
└────────┬─────────┘
         │
         │ 1:N
         ▼
┌──────────────────┐
│     messages     │
└────────┬─────────┘
         │
         │ 1:N
         ▼
┌──────────────────┐
│ message_delivery │
└──────────────────┘

messages
   │
   │ 1:N
   ▼
message_media
   │
   │ N:1
   ▼
media_objects
```

---

# 197. Recommended SQL Schema Organization

For a modular monolith, use PostgreSQL schemas where useful:

```text
public
auth
identity
connection
messaging
media
calling
security
```

Alternatively, keep a single PostgreSQL schema with strict module ownership.

The choice should be made based on operational simplicity.

---

# 198. Suggested Module Ownership

```text
auth
 ├── users
 ├── sessions
 └── verification state

identity
 ├── devices
 ├── identity_keys
 ├── signed_prekeys
 └── one_time_prekeys

connection
 ├── connections
 ├── connection_members
 └── connection_invitations

messaging
 ├── conversations
 ├── messages
 └── message_delivery

media
 ├── media_objects
 └── message_media

calling
 └── calls

security
 ├── security_events
 └── audit_events
```

---

# 199. Final Database Architecture

```text
                         QUEPII
                            │
                     Application API
                            │
                            ▼
                    ┌───────────────┐
                    │  PostgreSQL   │
                    └───────┬───────┘
                            │
       ┌────────────────────┼────────────────────┐
       │                    │                    │
       ▼                    ▼                    ▼
     Auth               Connection            Messaging
       │                    │                    │
       ▼                    ▼                    ▼
    Sessions           Relationship          Messages
    Devices            Conversation          Delivery
    Keys               Invitations           Media refs
       │                    │                    │
       └────────────────────┼────────────────────┘
                            │
                            ▼
                      Media Metadata
                            │
                            ▼
                    Encrypted Object Store

                  Redis
                    │
       ┌────────────┼─────────────┐
       ▼            ▼             ▼
   Presence     Rate Limits   Ephemeral Calls

                  Clients
                    │
                    ▼
             Private Plaintext
                    │
                    ▼
                 E2EE
                    │
                    ▼
               Ciphertext
                    │
                    ▼
              PostgreSQL/
             Object Storage
```

---

# 200. Final Database Principle

The Quepii database must be designed under the assumption that **the database itself may eventually be compromised**.

Therefore:

```text
Minimize stored data.
Minimize retained data.
Minimize metadata.
Encrypt private content before storage.
Never store client private keys.
Never store message plaintext.
Never trust application checks alone for critical invariants.
Use database constraints and transactions.
Treat backups as sensitive.
Treat metadata as potentially sensitive.
Keep temporary data temporary.
Keep cryptographic secrets on trusted endpoints.
```

The most important architectural invariant is:

```text
                PRIVATE CONTENT
                       │
                       ▼
                  CLIENT E2EE
                       │
                       ▼
                    CIPHERTEXT
                       │
                       ▼
             ┌──────────────────┐
             │    PostgreSQL    │
             │                  │
             │   ciphertext     │
             │   metadata       │
             │   state          │
             └──────────────────┘

The database must never need the plaintext
to perform its core responsibilities.
```

**Database trust boundary:**

> PostgreSQL is trusted for data integrity, authorization state, routing metadata, and durable ciphertext storage—but it is not trusted with the plaintext of private conversations or the private cryptographic keys required to decrypt them.
