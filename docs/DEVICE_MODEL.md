# DEVICE_MODEL.md

# Quepii Device Model Specification

**Document Version:** 1.0
**Status:** Normative
**Product:** Quepii
**Platforms:** Android, iOS, Web
**Primary Database:** PostgreSQL
**Ephemeral State:** Redis
**Security Model:** Device-bound identity + End-to-End Encryption

---

# 1. Purpose

This document defines how Quepii models, registers, authenticates, verifies, manages, secures, revokes, and removes application devices.

The device model covers:

* physical devices
* application installations
* browser sessions
* cryptographic identities
* device registration
* device authentication
* device verification
* device linking
* multi-device messaging
* push notification registration
* biometric app lock
* session management
* device revocation
* compromised-device handling
* key rotation
* device replacement
* logout
* account deletion
* Web-specific behavior
* Android-specific behavior
* iOS-specific behavior
* device synchronization
* security events

---

# 2. Core Principle

A Quepii **user account** and a Quepii **device** are different security entities.

```text
User
 │
 ├── Device A
 │     └── Cryptographic Identity A
 │
 ├── Device B
 │     └── Cryptographic Identity B
 │
 └── Device C
       └── Cryptographic Identity C
```

A user may have multiple authenticated devices.

Every device MUST have its own cryptographic identity.

---

# 3. Device Trust Model

The backend should treat devices as independently authenticated endpoints.

```text
                    User Account
                         │
          ┌──────────────┼──────────────┐
          │              │              │
          ▼              ▼              ▼
      Android          iPhone          Web
      Device A         Device B       Device C
          │              │              │
          ▼              ▼              ▼
      Identity A      Identity B     Identity C
```

Compromise of one device MUST NOT automatically expose the private keys of another device.

---

# 4. What Is a Device?

For Quepii, a device is:

> A distinct application installation or browser security context capable of holding Quepii authentication and cryptographic state.

This is intentionally different from:

```text
physical hardware
```

because one physical device may contain:

```text
multiple app installations
multiple browser profiles
multiple OS users
```

---

# 5. Device Types

Initial device types:

```text
android
ios
web
```

Future types may include:

```text
desktop
macos
windows
linux
```

without changing the core device model.

---

# 6. Device Identity

Each device receives:

```text
device_id
```

The ID is server-side identity metadata.

It is NOT the cryptographic identity itself.

---

# 7. Device Identity Layers

Quepii uses multiple identity layers:

```text
Account Identity
      │
      ▼
Device Identity
      │
      ▼
Cryptographic Identity
      │
      ▼
Session / Authentication Credentials
```

These layers MUST NOT be conflated.

---

# 8. Account Identity

The account identifies the user.

Example:

```text
user_id = usr_...
```

It represents:

```text
"this is the Quepii account"
```

---

# 9. Device Identity

The device identifies one application installation/security endpoint.

Example:

```text
device_id = dev_...
```

It represents:

```text
"this is one registered Quepii endpoint"
```

---

# 10. Cryptographic Identity

The cryptographic identity consists of a private/public key pair.

Conceptually:

```text
Private Key
     │
     ├── stays on device
     │
     ▼
Public Key
     │
     └── registered with server
```

The private key MUST NEVER be uploaded to the backend.

---

# 11. Device Identity Key

Every device MUST have a long-term identity key.

The exact algorithm MUST be defined in:

```text
CRYPTOGRAPHY_SPEC.md
```

The database stores only the public component.

---

# 12. Private Key Storage

Private keys MUST remain in trusted device storage.

Android:

```text
Android Keystore
```

iOS:

```text
Keychain
Secure Enclave where supported and appropriate
```

Web:

```text
Web Crypto
browser protected storage
IndexedDB for encrypted key material where necessary
```

The exact browser implementation must account for the weaker persistence/security guarantees of web environments.

---

# 13. Device Database Record

The server-side device record should conceptually contain:

```text
device_id
user_id
platform
device name
app version
OS version
public identity key
verification status
status
created_at
last_seen_at
revoked_at
```

---

# 14. Device Table

Canonical database table:

```text
devices
```

Suggested schema:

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

# 15. Device Lifecycle

A device follows:

```text
DISCOVERED
    │
    ▼
REGISTERED
    │
    ▼
AUTHENTICATED
    │
    ▼
ACTIVE
    │
    ├───────────────┐
    │               │
    ▼               ▼
VERIFIED        UNVERIFIED
    │               │
    └───────┬───────┘
            │
            ▼
         REVOKED
            │
            ▼
         DELETED
```

---

# 16. Device States

Required server states:

```text
active
revoked
```

Verification is a separate state.

A device can therefore be:

```text
active + unverified
active + verified
revoked + previously verified
```

---

# 17. Why Status and Verification Are Separate

These represent different concepts.

```text
status
```

answers:

> Can this device currently access the account?

```text
verification_status
```

answers:

> Has this device's cryptographic identity been trusted/verified?

---

# 18. Verification States

Recommended:

```text
unverified
verified
changed
revoked
```

---

# 19. Active Device

An active device:

* can authenticate
* can establish sessions
* can receive authorized data
* can send messages
* can participate in calls
* can receive push notifications
* may participate in E2EE sessions

provided all other authorization conditions are satisfied.

---

# 20. Revoked Device

A revoked device:

```text
MUST NOT
```

* create new authenticated sessions
* refresh revoked sessions
* send new messages
* access new media
* participate in new calls
* receive new private content
* register new push tokens

Existing credentials associated with the device should be invalidated.

---

# 21. Device Revocation

Device revocation can be initiated by:

```text
user
security system
administrator under controlled support process
automatic compromise-response mechanism
```

The normal product flow should allow a user to revoke their own device.

---

# 22. Device Revocation Flow

```text
User Device A
     │
     │ revoke Device B
     ▼
Backend
     │
     ├── mark Device B revoked
     ├── revoke sessions
     ├── invalidate push tokens
     ├── invalidate active auth credentials
     ├── emit security event
     └── notify remaining trusted devices
```

---

# 23. Revocation Must Be Server-Enforced

Client-side logout is insufficient.

The backend MUST check:

```text
device.status == active
```

before authorizing sensitive operations.

---

# 24. Device Session Model

One device may have multiple sessions.

Example:

```text
Device A
 ├── Session 1
 ├── Session 2
 └── Session 3
```

However, mobile apps will usually have one primary active session while web environments may have several browser contexts.

---

# 25. Session vs Device

A session is temporary authentication state.

A device is a long-lived endpoint identity.

```text
Device
  │
  ├── Session
  ├── Session
  └── Session
```

Revoking the device MUST revoke all associated sessions.

---

# 26. Session Table

Suggested:

```text
sessions
```

```sql
CREATE TABLE sessions (
    id UUID PRIMARY KEY,

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    device_id UUID NOT NULL
        REFERENCES devices(id)
        ON DELETE CASCADE,

    refresh_token_hash TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_used_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ
);
```

---

# 27. Device Authentication

Every protected API request should establish:

```text
user
+
device
+
session
```

The backend MUST verify that all three are consistent.

---

# 28. Authentication Chain

```text
Access Token
     │
     ▼
Session
     │
     ▼
Device
     │
     ▼
User
```

If any link is invalid:

```text
authorization fails
```

---

# 29. Access Token

Access tokens should identify:

```text
user_id
device_id
session_id
token expiry
token type
```

Do not place private message data in access tokens.

---

# 30. Refresh Token

Refresh tokens are associated with a specific session.

A refresh token MUST NOT allow a revoked device to regain access.

---

# 31. Refresh Token Rotation

Recommended:

```text
refresh token N
       │
       ▼
refresh
       │
       ├── revoke N
       └── issue N+1
```

Reuse detection should trigger session/device security handling.

---

# 32. Device Registration

New device registration should involve:

```text
1. account authentication
2. device identity generation
3. public-key registration
4. device record creation
5. session creation
6. optional device verification
7. E2EE synchronization
```

---

# 33. Device Registration Security

The backend MUST NOT allow an attacker who only knows:

```text
user_id
```

to register an arbitrary trusted device.

Account authentication and/or an existing trusted-device approval mechanism is required.

---

# 34. New Device Security

A new device is a major security event.

Example:

```text
New iPhone registered
```

Existing trusted devices SHOULD receive a security notification.

---

# 35. Device Verification

Device verification establishes confidence that:

```text
the device's cryptographic identity
```

is controlled by the intended user.

---

# 36. Verification Methods

Possible methods:

```text
existing-device approval
QR code verification
security code comparison
key fingerprint comparison
passkey/WebAuthn-assisted approval
```

The exact method should be specified in the cryptography/security architecture.

---

# 37. QR Device Verification

Example:

```text
Phone A
   │
   │ displays QR
   ▼
Phone B
   │
   │ scans QR
   ▼
Key verification
   │
   ▼
Trusted relationship
```

QR data MUST be:

```text
short-lived
single-use
authenticated
non-sensitive
```

---

# 38. Device Fingerprint

A human-readable cryptographic fingerprint may be displayed.

Example:

```text
7F2A 19C4
B1D0 83E7
91AA 02FE
```

The exact fingerprint construction belongs in `CRYPTOGRAPHY_SPEC.md`.

---

# 39. Device Verification Notification

When a new device is added:

```text
"New device linked"
```

should be generated as a security event.

Notification content should avoid exposing sensitive metadata.

---

# 40. Device Change Detection

The app should detect important changes such as:

```text
identity key changed
device revoked
secure storage unavailable
session invalidated
account credentials changed
```

---

# 41. Cryptographic Identity Change

If a device's identity public key unexpectedly changes, treat it as a security-sensitive event.

Possible state:

```text
verification_status = changed
```

The application should require appropriate re-verification.

---

# 42. Key Rotation

Key rotation may occur because of:

```text
scheduled rotation
security event
device replacement
algorithm migration
identity compromise
```

A rotated public key must be associated with the correct device and version.

---

# 43. Device Identity History

For security-sensitive deployments, maintain limited historical records:

```text
device_id
previous key fingerprint
new key fingerprint
rotation reason
timestamp
```

Do not retain private keys.

---

# 44. E2EE Device Model

The server should think in terms of:

```text
User
 ├── Device A
 │    └── Identity A
 │
 ├── Device B
 │    └── Identity B
 │
 └── Device C
      └── Identity C
```

A message recipient is therefore potentially:

```text
recipient user
     │
     ├── device A
     ├── device B
     └── device C
```

---

# 45. Multi-Device Encryption

When a user has multiple devices, the sender must support delivery to authorized recipient devices according to the selected E2EE protocol.

The server may route ciphertext separately to:

```text
recipient_device_1
recipient_device_2
recipient_device_3
```

without decrypting it.

---

# 46. Sender Device

Each encrypted message should be associated with the sending device at the server level.

```text
sender_device_id
```

This enables:

* device routing
* abuse detection
* device revocation
* security auditing
* synchronization

---

# 47. Recipient Device Routing

The backend may know:

```text
recipient_user_id
recipient_device_id
```

but should not know the plaintext message.

---

# 48. Device-Specific Message State

Delivery status may be device-specific.

Example:

```text
Message M1

Device A → delivered
Device B → delivered
Device C → pending
```

This is why:

```text
message_delivery
```

contains `device_id`.

---

# 49. Self-Synchronization

A user may need to synchronize encrypted state between their own devices.

Example:

```text
Phone A
   │
   ├── encrypted message
   │
   ▼
Phone B
```

The server should only transport ciphertext.

Plaintext synchronization should happen through the E2EE protocol.

---

# 50. Device Linking

Device linking should follow:

```text
Existing trusted device
        │
        ▼
Generate short-lived linking session
        │
        ▼
New device
        │
        ▼
Authenticate
        │
        ▼
Verify
        │
        ▼
Create device identity
        │
        ▼
Register public key
        │
        ▼
Establish E2EE trust
```

---

# 51. Device Linking Token

Linking tokens should be:

```text
short-lived
single-use
high entropy
server-verifiable
```

Store only a secure representation where possible.

---

# 52. Device Linking Expiration

Example:

```text
5–10 minutes
```

may be appropriate, but the exact duration should be configurable based on threat modeling.

---

# 53. Device Linking Cancellation

The initiating device must be able to cancel an active linking operation.

The server must invalidate the linking token.

---

# 54. Device Linking Failure

If linking fails:

```text
new device MUST NOT become trusted
```

Partial device records should be safely cleaned up or marked incomplete.

---

# 55. Pending Device Registration

A temporary registration may use:

```text
pending_devices
```

if the architecture requires it.

However, avoid persistent temporary state unless needed.

---

# 56. Web Device Model

A browser should be treated as a distinct device/security endpoint.

Example:

```text
Chrome Profile A
    │
    ▼
Web Device A
```

Firefox Profile B:

```text
Firefox Profile B
    │
    ▼
Web Device B
```

They should not automatically share cryptographic state.

---

# 57. Web Browser Isolation

Do not assume:

```text
same physical computer
```

means:

```text
same trusted device
```

Different browser profiles should be treated independently unless explicitly linked.

---

# 58. Web Private Key Protection

Web cryptographic state must be protected using browser-supported secure primitives.

Prefer:

```text
Web Crypto API
```

for cryptographic operations where supported.

Do not store raw private keys as ordinary plaintext local-storage strings.

---

# 59. localStorage

Sensitive private key material MUST NOT be casually stored in:

```text
localStorage
```

because JavaScript-accessible storage is exposed to the page context.

---

# 60. IndexedDB

IndexedDB may be used for encrypted application state.

Private keys should be stored using appropriate Web Crypto key handling where possible.

---

# 61. Web Session

Web sessions should be bound to:

```text
browser context
device identity
session identity
```

---

# 62. Web Logout

Logout should:

```text
revoke current session
clear local authentication state
lock/clear sensitive cached state according to policy
```

It does not necessarily revoke the entire web device unless the user chooses:

```text
Remove this device
```

---

# 63. Mobile Device Model

Android and iOS should maintain:

```text
device identity
authentication state
E2EE keys
local encrypted database
push token
app-lock state
```

within platform security boundaries.

---

# 64. Mobile Secure Storage

Use platform mechanisms:

```text
Android:
Keystore
Encrypted storage where appropriate

iOS:
Keychain
Secure Enclave where appropriate
```

Never implement a fake software-only key vault if the platform secure facilities can be used.

---

# 65. Biometric Authentication

Biometric authentication is primarily a local device security mechanism.

It does NOT directly authenticate the user to the Quepii backend.

Conceptually:

```text
Biometric
   │
   ▼
OS authentication
   │
   ▼
Unlock protected local key
   │
   ▼
Quepii cryptographic state
```

---

# 66. Biometric Failure

After repeated biometric failure:

```text
OS-level security controls
```

should determine lockout behavior.

Quepii should not attempt to bypass platform biometric protection.

---

# 67. App Lock

The app may support:

```text
app_lock_enabled
lock_timeout
```

The actual secret or biometric template remains outside the server.

---

# 68. App Backgrounding

When the app moves to background:

```text
sensitive UI should be hidden
```

where platform APIs permit it.

Examples:

```text
Android FLAG_SECURE
iOS application snapshot protection
Web page visibility handling
```

The exact platform implementation belongs to the client architecture.

---

# 69. Face-Down Privacy

A face-down privacy trigger may be implemented where platform sensors and APIs permit it.

It should be treated as:

```text
UX privacy feature
```

not as a cryptographic security mechanism.

---

# 70. Screenshot Protection

Some platforms can restrict screenshots.

This does not prevent:

```text
external camera
screen recording where permitted
another device photographing screen
```

The device model must not claim absolute screenshot prevention.

---

# 71. Push Notification Device Binding

Each push token should be associated with:

```text
device_id
provider
token
```

---

# 72. Push Providers

Possible providers:

```text
Android → FCM
iOS → APNs
Web → Web Push
```

---

# 73. Push Token Rotation

Push tokens can change.

The client must update the backend when:

```text
token changes
app reinstall occurs
OS changes token
permission changes
```

---

# 74. Push Token Revocation

When a device is revoked:

```text
all active push tokens for the device
```

must be invalidated.

---

# 75. Notification Privacy

Push notifications MUST NOT contain private plaintext such as:

```text
"John: I love you ❤️"
```

unless the product explicitly chooses a weaker privacy mode.

Default:

```text
"New message"
```

or another privacy-preserving generic notification.

---

# 76. Device Presence

Presence should be associated with device activity.

Example:

```text
User
 ├── Phone → online
 └── Web → online
```

The user can be considered online if at least one eligible device is active.

---

# 77. Presence Source of Truth

Presence is ephemeral and belongs primarily in Redis.

Example:

```text
presence:user:{user_id}
presence:device:{device_id}
```

with TTL.

---

# 78. Device Heartbeat

Active clients may send periodic heartbeats.

The server may update:

```text
last_seen_at
```

but should avoid excessively writing heartbeat events to PostgreSQL.

Use Redis for high-frequency state.

---

# 79. Device Last Seen

`last_seen_at` is approximate.

It should not be interpreted as an exact physical activity timestamp.

---

# 80. Device Network Metadata

The backend may temporarily observe:

```text
IP address
connection source
TLS connection metadata
```

These should have explicit retention and logging policies.

Avoid storing IP addresses indefinitely unless justified.

---

# 81. IP Hashing

If abuse detection requires historical correlation, a protected/hash representation may be used.

However:

> A hash of an IP address may still be personal/sensitive information.

It must not automatically be treated as anonymous.

---

# 82. Device Fingerprinting

Quepii should avoid invasive browser fingerprinting.

Do not collect unnecessary:

```text
canvas fingerprints
font fingerprints
hardware fingerprints
tracking identifiers
```

unless explicitly required and reviewed.

---

# 83. Device Name

A user may assign:

```text
"My iPhone"
"Personal Laptop"
"Work Phone"
```

The name is user-visible metadata.

Do not use device names as authentication credentials.

---

# 84. Device Metadata

Allowed:

```text
platform
app version
OS version
device display name
```

Avoid unnecessary hardware identifiers.

---

# 85. Hardware Identifiers

Do not persist identifiers such as:

```text
IMEI
serial number
MAC address
advertising ID
```

unless there is an explicitly justified requirement.

They are generally unnecessary for Quepii's device security model.

---

# 86. Device Installation Identifier

A random installation identifier may be generated:

```text
installation_id
```

It should not be derived from hardware identifiers.

---

# 87. App Reinstallation

App uninstall/reinstall should normally create a new device identity.

Conceptually:

```text
Old Installation
      │
      ▼
Uninstall
      │
      ▼
New Installation
      │
      ▼
New Device Identity
```

The new installation should not automatically inherit trust merely because it runs on the same physical hardware.

---

# 88. Device Replacement

When a user buys a new phone:

```text
Old Device
    │
    ├── remains active
    │
    └── user may revoke

New Device
    │
    └── new identity
```

---

# 89. Device Theft

If a device is stolen:

```text
User should revoke device remotely.
```

The backend must invalidate:

```text
sessions
push tokens
future access
```

associated with that device.

---

# 90. Stolen Device Limitation

Remote revocation does not guarantee deletion of data already cached locally on the stolen device.

Therefore the local app should support:

```text
encrypted local database
key protection
app lock
automatic lock
platform secure storage
```

**Implementation note:** Web/mobile app lock gates UI without ending the server session. Push tokens bind to `device_id` and are revoked with the device. Native BiometricPrompt / LocalAuthentication / FLAG_SECURE remain platform follow-ups; see `docs/PRIVACY_ARCHITECTURE.md`.

---

# 91. Device Compromise

If a device is compromised by malware or an attacker with privileged access:

```text
E2EE cannot guarantee protection of plaintext while it is being displayed or processed on that endpoint.
```

The device should be revoked immediately.

---

# 92. Compromise Response

Recommended sequence:

```text
1. Revoke device
2. Revoke sessions
3. Invalidate push tokens
4. Mark cryptographic identity compromised
5. Notify trusted devices
6. Re-establish E2EE trust
7. Register replacement device
```

---

# 93. Device Revocation and E2EE

Revoking authentication access does not magically erase cryptographic material already present on the device.

The protocol must account for:

```text
future message delivery
future key establishment
device removal
session rotation
```

---

# 94. Device Removal

User-facing action:

```text
Remove device
```

should mean:

```text
revoke device
+
revoke sessions
+
invalidate push tokens
+
prevent future access
```

The exact E2EE consequences are defined by the cryptographic protocol.

---

# 95. Device Security Event

Examples:

```text
device_registered
device_verified
device_unverified
device_key_changed
device_revoked
device_removed
new_session_created
session_revoked
push_token_changed
```

---

# 96. Device Audit Events

Audit metadata should include:

```text
device_id
user_id
event_type
timestamp
request correlation ID
```

Avoid storing sensitive request contents.

---

# 97. Device Notifications

Important events may notify other trusted devices:

```text
New device linked
Device removed
Security key changed
Session revoked
```

---

# 98. Multi-Device Limits

Quepii may impose a maximum number of devices.

Example:

```text
maximum_devices_per_user = configurable
```

Do not hard-code the limit into the data model.

---

# 99. Device Limit Enforcement

When maximum devices are reached:

```text
new device registration
```

should fail unless the user removes an existing device.

---

# 100. Device Ordering

Devices may have:

```text
created_at
last_seen_at
```

for UI ordering.

Do not interpret "most recently used" as "most trusted."

---

# 101. Trusted Device

A trusted device is one that:

```text
is authenticated
+
is active
+
has passed required verification
```

Trust should not be based solely on:

```text
device name
IP address
OS
```

---

# 102. Untrusted Device

An unverified device may be:

```text
authenticated
```

but restricted from certain security-sensitive operations until verification.

The exact restrictions should be explicitly defined.

---

# 103. Device Trust Levels

If needed:

```text
unverified
verified
high_assurance
revoked
```

Avoid creating unnecessary trust levels.

---

# 104. Device Authentication vs E2EE Trust

These are different:

```text
Authentication trust
```

means:

> The backend accepts this device as belonging to the account.

```text
E2EE trust
```

means:

> The device's cryptographic identity is accepted for encrypted communication.

Both should be managed explicitly.

---

# 105. Device Public-Key Directory

The backend may expose public cryptographic information for:

```text
identity keys
signed prekeys
one-time prekeys
```

only to authorized clients and according to the E2EE protocol.

---

# 106. Key Directory Integrity

Public-key retrieval must protect against:

```text
key substitution
unauthorized modification
rollback
```

through authenticated protocols and device verification.

---

# 107. Device Key Rollback

The server should not silently replace a device's identity key.

Unexpected replacement should create a security event.

---

# 108. Device Key Backup

Do not automatically back up private device keys to the server.

If backup is introduced:

```text
separate recovery design
strong user authentication
explicit user action
encrypted recovery material
carefully designed threat model
```

is required.

---

# 109. Recovery Codes

If Quepii uses recovery codes, they should be:

```text
high entropy
one-time or limited-use
hashed where server verification permits
never logged
never returned after creation
```

---

# 110. Recovery vs Device Trust

Recovery should not silently bypass device verification.

A recovery process may establish a new root of trust, but this must be explicit and auditable.

---

# 111. Device Authentication Failures

Repeated suspicious authentication failures may trigger:

```text
rate limiting
temporary lock
security event
additional verification
```

Do not permanently lock accounts based solely on unreliable heuristics.

---

# 112. Device Rate Limits

Rate limits may be applied to:

```text
device registration
login
token refresh
verification
QR linking
key retrieval
message sending
media upload
call setup
```

Redis is preferred for high-frequency counters.

---

# 113. Device API Authorization

Every device API request must validate:

```text
authenticated user
authenticated device
active session
device status
resource ownership
```

---

# 114. IDOR Protection

A user must not be able to access another user's device by changing:

```text
device_id
```

in an API request.

Authorization MUST be server-side.

---

# 115. Device List API

A user may retrieve:

```text
their devices
```

but never arbitrary users' devices.

Example:

```text
GET /v1/devices
```

---

# 116. Device Detail API

Example:

```text
GET /v1/devices/{deviceId}
```

must enforce:

```text
device.user_id == authenticated_user_id
```

---

# 117. Device Revocation API

Example:

```text
POST /v1/devices/{deviceId}/revoke
```

The authenticated user must own the target device.

---

# 118. Current Device Protection

The UI should clearly distinguish:

```text
This device
```

from:

```text
Other devices
```

Revoking the current device should have an explicit confirmation because it will terminate the current session.

---

# 119. Last Trusted Device

The product must define behavior when a user attempts to revoke their last trusted device.

Possible policy:

```text
allow and require re-authentication
```

or:

```text
prevent until replacement device is established
```

The exact policy should be finalized with the authentication/recovery specification.

---

# 120. Account Deletion and Devices

When account deletion completes:

```text
all device records
all sessions
all push tokens
all device authentication state
```

should be removed or appropriately anonymized.

Cryptographic public-key records should no longer be usable for future authentication.

---

# 121. Device Database Indexes

Recommended:

```sql
CREATE INDEX devices_user_idx
ON devices(user_id);

CREATE INDEX devices_user_status_idx
ON devices(user_id, status);

CREATE INDEX devices_last_seen_idx
ON devices(last_seen_at);

CREATE INDEX devices_verification_idx
ON devices(user_id, verification_status);
```

---

# 122. Device Uniqueness

Do not rely on:

```text
device name
OS
IP
hardware identifier
```

for uniqueness.

`device_id` is the canonical server-side identifier.

---

# 123. Device ID Entropy

Device IDs should be generated using a cryptographically secure random or UUIDv7 mechanism.

They must not be predictable.

---

# 124. Device ID Exposure

Device IDs may appear in authenticated API responses.

They should not provide access by themselves.

Knowing:

```text
device_id
```

must never be sufficient to access that device's data.

---

# 125. Device ID in URLs

Device IDs may appear in authenticated resource URLs.

Never put:

```text
private key
refresh token
session secret
```

in URLs.

---

# 126. Device State Synchronization

The client may periodically synchronize:

```text
device status
verification status
key state
session state
```

If the server reports:

```text
revoked
```

the client must immediately stop using the device for protected operations.

---

# 127. Offline Device Behavior

If a device goes offline:

```text
local encrypted data remains available according to local policy
```

but server access requires later authentication.

Offline mode must not bypass local app-lock requirements.

---

# 128. Offline E2EE

Messages created offline may be queued locally.

The local queue should contain:

```text
encrypted message
destination metadata
delivery state
```

not unnecessary plaintext copies.

---

# 129. Local Message Queue

Example:

```text
Outgoing Queue
 ├── encrypted message A
 ├── encrypted message B
 └── encrypted media reference C
```

The queue must be protected by the same local security boundary as the message database.

---

# 130. Device Storage Encryption

Where possible, rely on:

```text
OS full-device encryption
+
application-level encryption for sensitive local data
+
secure key storage
```

Do not assume full-device encryption alone is sufficient.

---

# 131. Secure Deletion

Deleting a local file does not guarantee cryptographic erasure on flash storage.

Prefer:

```text
key destruction
```

for encrypted local data where practical.

---

# 132. Cryptographic Erasure

If local content is encrypted with an application-controlled key:

```text
destroying the key
```

can render the encrypted data inaccessible.

This is generally more reliable than trying to overwrite flash storage.

---

# 133. Device Lock

If the app is locked:

```text
private message plaintext
media
call history
```

should not be displayed until authentication succeeds.

---

# 134. Background Snapshot Protection

The application should prevent sensitive UI from appearing in OS task switcher snapshots where platform APIs permit.

---

# 135. Web Background Protection

The web application should react to:

```text
visibilitychange
```

and related browser lifecycle events.

Possible action:

```text
hide/blur sensitive UI
lock application
```

according to privacy settings.

---

# 136. Device Capability Metadata

The server may receive limited capability information such as:

```text
supports_video
supports_push
supports_webauthn
supports_e2ee_version
```

Only store it if required.

---

# 137. Capability Versioning

Clients should send:

```text
app_version
protocol_version
```

so the backend can safely manage compatibility.

---

# 138. Minimum Supported Version

The backend may enforce:

```text
minimum_supported_app_version
```

for security-critical upgrades.

Old clients may be forced to upgrade when they no longer meet security requirements.

---

# 139. Protocol Compatibility

A device should advertise supported E2EE protocol versions.

Example:

```text
protocol_versions:
[
    1
]
```

The backend should reject unsupported combinations rather than silently downgrade.

---

# 140. Downgrade Protection

Security-sensitive protocols MUST NOT silently downgrade to weaker cryptographic algorithms or older insecure versions.

---

# 141. Device Clock

The device clock MUST NOT be trusted for security decisions.

Server timestamps should determine:

```text
token expiry
invitation expiry
session expiry
```

The client clock may be used for UI only.

---

# 142. Device Replay Protection

Authentication and device-linking operations must include:

```text
nonce
timestamp
challenge
single-use token
```

where required by the protocol.

---

# 143. Device Challenge

A challenge should be:

```text
random
single-use
short-lived
bound to intended operation
```

---

# 144. Device Attestation

Platform attestation may be considered:

```text
Android Play Integrity
Apple App Attest
```

where supported and appropriate.

Attestation MUST be treated as an additional signal, not an absolute proof that a device is uncompromised.

---

# 145. Attestation Data

Do not permanently store unnecessary raw attestation payloads.

Store only the minimum result required for the security decision.

---

# 146. Rooted / Jailbroken Devices

Quepii may detect some device integrity signals.

However:

```text
root detection
jailbreak detection
```

must not be represented as an absolute security guarantee.

Users should not be falsely told that a device is guaranteed secure merely because an integrity check passed.

---

# 147. Device Integrity Event

Potential event:

```text
device_integrity_warning
```

The app may respond with:

```text
warning
additional verification
restricted functionality
```

depending on the finalized security policy.

---

# 148. Hardware Security

Where platform APIs allow:

```text
Secure Enclave
Android Keystore hardware-backed keys
```

may strengthen protection.

The application should detect whether keys are:

```text
hardware-backed
software-backed
unknown
```

if that information is reliable and useful.

---

# 149. Hardware Security Metadata

If stored, classify it as security-sensitive metadata.

Do not treat it as proof that the entire device is trustworthy.

---

# 150. Device Migration

A user moving from:

```text
Phone A → Phone B
```

should create a new device identity.

The old device should remain active until:

```text
user explicitly revokes it
```

or the product's migration flow transfers/retires it.

---

# 151. Device Migration Security

Migration should require:

```text
authentication
+
existing-device approval or strong recovery
+
new device key generation
+
E2EE key synchronization/re-establishment
```

---

# 152. Device Transfer QR

If QR is used:

```text
QR code
   │
   ├── short-lived
   ├── single-use
   ├── authenticated
   └── no plaintext private keys
```

Never encode raw private keys into an ordinary QR code.

---

# 153. Device Transfer Payload

A transfer payload may contain:

```text
public identifiers
ephemeral public keys
challenge
session information
```

but sensitive private material should be transferred only through a securely authenticated encrypted channel defined by the cryptographic protocol.

---

# 154. Device Pairing

Pairing should establish:

```text
Device A ↔ Device B
```

with mutual authentication.

---

# 155. Device Pairing Trust

After pairing:

```text
Device B
```

can become trusted for account synchronization.

This does not automatically imply that every future device is trusted.

---

# 156. Device Removal from E2EE

When a device is removed, the cryptographic system should prevent that device from receiving future encrypted content.

This may require:

```text
session rotation
recipient device list update
key rotation
```

depending on the selected E2EE protocol.

---

# 157. Group-Like Complexity

Although Quepii is a two-person application, multi-device support creates a logical multi-endpoint environment:

```text
User A:
  A1
  A2

User B:
  B1
  B2
```

The E2EE protocol therefore needs to address:

```text
A1 ↔ B1
A1 ↔ B2
A2 ↔ B1
A2 ↔ B2
```

without requiring the server to decrypt messages.

---

# 158. Device Addressing

The cryptographic layer should use device-level addressing where required.

The server may route based on:

```text
user_id
device_id
public-key records
```

---

# 159. Device Availability

The backend may determine whether a device is:

```text
connected
offline
temporarily unavailable
```

using Redis/WebSocket state.

This is operational metadata, not a security guarantee.

---

# 160. Device Message Queue

Offline delivery may use PostgreSQL message state.

Example:

```text
message
   │
   ├── device A → delivered
   └── device B → pending
```

---

# 161. Device Synchronization Cursor

Each device may maintain:

```text
sync cursor
```

or server-side synchronization state.

The cursor should not grant access by itself.

---

# 162. Device Sync Authorization

Sync requests must verify:

```text
authenticated user
+
authenticated device
+
active session
```

before returning encrypted content.

---

# 163. Device Sync Isolation

A device must only receive:

```text
content authorized for that device/account
```

Never return another user's encrypted messages merely because the client knows a message ID.

---

# 164. Device-Level Rate Limits

Recommended limits include:

```text
login attempts
refresh attempts
device linking attempts
QR redemption
verification attempts
key retrieval
message submission
media upload
call initiation
```

---

# 165. Device Abuse Detection

Security monitoring may correlate:

```text
device
account
IP
authentication failures
rate-limit violations
```

but should minimize long-term retention.

---

# 166. Device Security Logs

Security logs should contain:

```text
device_id
user_id
event
timestamp
result
```

Avoid:

```text
message plaintext
private keys
session tokens
refresh tokens
```

---

# 167. Device Support / Customer Service

Support staff should not have unrestricted access to:

```text
private conversations
private media
private keys
```

Support tooling should operate primarily on:

```text
account state
device metadata
security events
```

---

# 168. Administrative Device Access

Administrators must not be able to impersonate arbitrary user devices merely by changing:

```text
device_id
```

All privileged support actions require separate controlled mechanisms and auditing.

---

# 169. Device Security Incident

When a device security incident occurs:

```text
1. identify device
2. revoke device
3. invalidate sessions
4. invalidate push tokens
5. record security event
6. notify user
7. evaluate E2EE key impact
8. establish replacement device
9. rotate affected trust relationships where required
```

---

# 170. Device Compromise and Historical Messages

Revoking a device does not automatically protect historical plaintext that was already available on that device.

The threat model must distinguish:

```text
future confidentiality
```

from:

```text
past endpoint exposure
```

---

# 171. Forward Secrecy

The E2EE protocol should provide forward secrecy according to its design.

Device revocation should prevent future communication from being delivered to the revoked endpoint, but cannot erase already decrypted historical content.

---

# 172. Post-Compromise Security

Where supported by the selected E2EE protocol, new sessions/ratchet states should recover security after a compromised endpoint is replaced.

Exact guarantees belong in:

```text
CRYPTOGRAPHY_SPEC.md
```

---

# 173. Device Database Retention

Recommended retention:

```text
active devices
→ retained while active

revoked devices
→ retained for limited security/audit period

deleted accounts
→ remove/anonymize according to deletion policy
```

---

# 174. Device Record Deletion

Do not immediately delete every revoked device record if doing so would:

```text
break auditability
allow identifier reuse
lose incident evidence
```

Instead:

```text
revoked
```

may be retained for a defined period.

---

# 175. Device ID Reuse

Device IDs MUST NOT be reused.

Once generated:

```text
dev_x
```

should never later identify another device.

---

# 176. Push Token Retention

Push tokens should be removed when:

```text
device revoked
token invalidated
user logs out where appropriate
provider reports token invalid
account deleted
```

---

# 177. Device Logout

Normal logout:

```text
revoke current session
```

does not necessarily mean:

```text
revoke device
```

The UI should distinguish:

```text
Log out
```

from:

```text
Remove this device
```

---

# 178. Logout and E2EE Keys

Logout should not automatically destroy cryptographic identity keys unless the product explicitly defines logout as device removal.

This distinction is important for reliable device reauthentication.

---

# 179. App Data Clear

If a user clears app data:

```text
local credentials
local keys
local cache
```

may be destroyed.

The server should treat the next installation as a new device unless a secure recovery/linking mechanism is used.

---

# 180. Device Recovery

A device recovery flow must not silently recreate the old device identity.

Preferred:

```text
New device
   │
   ▼
new device identity
   │
   ▼
authenticated recovery
   │
   ▼
new E2EE trust
```

---

# 181. Device Model and Account Model

Final relationship:

```text
                         USER
                          │
          ┌───────────────┼───────────────┐
          │               │               │
          ▼               ▼               ▼
      DEVICE A        DEVICE B        DEVICE C
          │               │               │
          ▼               ▼               ▼
     Identity A       Identity B      Identity C
          │               │               │
          └───────────────┼───────────────┘
                          │
                     Account Trust
```

---

# 182. Device Model and Couple Connection

Quepii's two-user connection remains:

```text
USER A
 │
 ├── DEVICE A1
 └── DEVICE A2
       │
       │
   CONNECTION
       │
       │
 ┌─────┴─────┐
 │           │
USER B
 │
 ├── DEVICE B1
 └── DEVICE B2
```

The connection is between users.

E2EE operates between authorized devices.

---

# 183. Important Distinction

Do NOT model the product as:

```text
Device A ↔ Device B
```

only.

The product relationship is:

```text
User A ↔ User B
```

while the security endpoints are:

```text
A1 ↔ B1
A1 ↔ B2
A2 ↔ B1
A2 ↔ B2
```

according to the cryptographic protocol.

---

# 184. Device State Machine

```text
                 ┌─────────────┐
                 │  DISCOVERED │
                 └──────┬──────┘
                        │
                        ▼
                 ┌─────────────┐
                 │ REGISTERED  │
                 └──────┬──────┘
                        │
                        ▼
                 ┌─────────────┐
                 │ AUTHENTICATED
                 └──────┬──────┘
                        │
                ┌───────┴────────┐
                ▼                ▼
          ┌───────────┐    ┌────────────┐
          │ VERIFIED  │    │ UNVERIFIED │
          └─────┬─────┘    └──────┬─────┘
                │                  │
                └────────┬─────────┘
                         │
                         ▼
                  ┌─────────────┐
                  │    ACTIVE   │
                  └──────┬──────┘
                         │
                         ▼
                  ┌─────────────┐
                  │   REVOKED   │
                  └──────┬──────┘
                         │
                         ▼
                  ┌─────────────┐
                  │   DELETED   │
                  └─────────────┘
```

---

# 185. Device Security Invariants

## INV-DEVICE-001

Every registered device belongs to exactly one user.

## INV-DEVICE-002

A device has exactly one canonical `device_id`.

## INV-DEVICE-003

A device's private identity key never leaves the trusted endpoint.

## INV-DEVICE-004

The server stores only public cryptographic identity material.

## INV-DEVICE-005

A revoked device cannot create new authorized sessions.

## INV-DEVICE-006

Revoking a device revokes its active sessions.

## INV-DEVICE-007

Revoking a device invalidates its push delivery authorization.

## INV-DEVICE-008

A device cannot access another user's resources.

## INV-DEVICE-009

Device IDs are not authentication credentials.

## INV-DEVICE-010

Device names are not authentication credentials.

## INV-DEVICE-011

A physical device is not automatically equivalent to a trusted Quepii device.

## INV-DEVICE-012

Every new installation receives a distinct device identity.

## INV-DEVICE-013

Device identity changes are security-sensitive.

## INV-DEVICE-014

Device verification and backend authentication are separate concepts.

## INV-DEVICE-015

Device revocation does not claim to erase already exposed local plaintext.

---

# 186. Device Threat Model

Important threats include:

```text
device theft
device loss
malware
rooted/jailbroken devices
session theft
refresh token theft
device impersonation
QR interception
device-linking attacks
key substitution
key rollback
push-token theft
browser compromise
local storage extraction
screen capture
shoulder surfing
SIM/account takeover
```

---

# 187. Device Threat Mitigations

Core controls:

```text
platform secure storage
short-lived access tokens
refresh token rotation
device-bound sessions
device verification
E2EE
public-key authentication
QR expiration
single-use pairing
device revocation
push-token invalidation
app lock
background privacy
rate limiting
security notifications
audit events
```

---

# 188. Device Security Checklist

## Identity

* [ ] Every device has unique ID
* [ ] Every device has unique cryptographic identity
* [ ] Private key never uploaded
* [ ] Public key registered

## Authentication

* [ ] Sessions bound to device
* [ ] Refresh tokens protected
* [ ] Device revocation enforced server-side
* [ ] Token rotation implemented

## E2EE

* [ ] Device public keys supported
* [ ] Prekeys supported
* [ ] Device verification supported
* [ ] Device removal handled
* [ ] Key changes detected

## Mobile

* [ ] Android Keystore
* [ ] iOS Keychain
* [ ] Secure Enclave where appropriate
* [ ] App lock
* [ ] Background privacy
* [ ] Local encrypted storage

## Web

* [ ] Web Crypto
* [ ] secure key handling
* [ ] no plaintext private keys in localStorage
* [ ] browser-context device identity
* [ ] visibility/background privacy

## Push

* [ ] device-bound tokens
* [ ] token rotation
* [ ] revoked-device invalidation
* [ ] no sensitive plaintext notification payloads

## Operations

* [ ] device security events
* [ ] device audit trail
* [ ] rate limiting
* [ ] compromise response
* [ ] backup/recovery design

---

# 189. Final Device Architecture

```text
                         QUEPII ACCOUNT
                               │
                 ┌─────────────┴─────────────┐
                 │                           │
             USER A                       USER B
                 │                           │
        ┌────────┼────────┐         ┌────────┼────────┐
        │        │        │         │        │        │
       A1       A2       A3        B1       B2       B3
        │        │        │         │        │        │
        ▼        ▼        ▼         ▼        ▼        ▼
     Identity Identity Identity  Identity Identity Identity
        │        │        │         │        │        │
        └────────┼────────┘         └────────┼────────┘
                 │                           │
                 └────────── E2EE ───────────┘
                              │
                              ▼
                         PostgreSQL
                              │
                    ciphertext + metadata
                              │
                              ▼
                       Object Storage
                              │
                    encrypted media only
```

---

# 190. Final Principle

Quepii must treat every installation as an independent security endpoint.

The server knows:

```text
which user owns a device
which device is active
which sessions exist
which public keys belong to the device
where encrypted data should be routed
```

The server must not obtain:

```text
the device's private cryptographic identity
message plaintext
media plaintext
biometric templates
local app-lock secrets
```

The fundamental security boundary is:

```text
                    TRUSTED ENDPOINT
                         │
                  Private Key
                         │
                  Plaintext Data
                         │
                       E2EE
                         │
                         ▼
                      SERVER
                         │
               Public Key + Ciphertext
                         │
                         ▼
                   Other Endpoint
```

**A Quepii device is therefore not merely a login session. It is a cryptographically identifiable, independently revocable security endpoint belonging to exactly one Quepii account.**
