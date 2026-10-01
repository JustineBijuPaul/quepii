# Quepii Threat Model

**Document:** `THREAT_MODEL.md`
**Product:** Quepii
**Document Type:** Threat Model & Security Risk Assessment
**Status:** Proposed
**Security Classification:** Internal Security Architecture
**Related Documents:**

* `PRODUCT_SPEC.md`
* `SECURITY_MODEL.md`
* `CRYPTOGRAPHY_SPEC.md`
* `DATABASE_SPEC.md`
* `API_SPEC.md`
* `PRIVACY_MODEL.md`
* `DEPLOYMENT_SECURITY.md`
* `SECURITY_TEST_PLAN.md`

---

# 1. Purpose

This document defines the threat model for Quepii.

The purpose is to identify:

* What needs protection
* Who may attack the system
* What attackers can access
* What attackers cannot access
* Where attacks can occur
* How attacks could affect users
* How threats are mitigated
* What risks remain after mitigation
* What security tests must be performed

The threat model applies to:

* Android
* iOS
* Web
* Backend
* PostgreSQL
* Redis
* Object storage
* WebSockets
* WebRTC
* TURN
* Push notifications
* Authentication
* Device management
* E2EE
* Media handling
* Connection management
* Infrastructure
* Administration

---

# 2. Threat Modeling Philosophy

Quepii follows a defense-in-depth model.

No single security mechanism is considered sufficient.

For example:

```text
TLS
 +
E2EE
 +
Authentication
 +
Authorization
 +
Secure Storage
 +
Device Verification
 +
Rate Limiting
 +
Monitoring
 +
Incident Response
```

provides stronger protection than relying on any one mechanism.

---

# 3. Core Security Principle

The primary security assumption is:

> **The Quepii backend should be treated as an untrusted intermediary for communication plaintext.**

The backend may:

* Authenticate users
* Authorize access
* Route messages
* Store ciphertext
* Store encrypted media
* Manage connections
* Provide realtime transport
* Provide call signaling
* Provide push notifications

The backend should not need to:

* Read messages
* Decrypt media
* Decrypt voice notes
* Decrypt snaps
* Read call content
* Possess user private keys

---

# 4. Threat Model Scope

The following components are in scope:

```text
┌─────────────────────────────────────────────────────┐
│                    QUEPII SYSTEM                    │
│                                                     │
│  Android Client                                     │
│  iOS Client                                         │
│  Web Client                                         │
│                                                     │
│  Authentication                                     │
│  Device Management                                  │
│  Connection Management                               │
│  E2EE Messaging                                     │
│  Media Encryption                                   │
│  Voice Notes                                        │
│  Snaps                                              │
│  Audio/Video Calls                                  │
│  WebSockets                                         │
│  Push Notifications                                 │
│                                                     │
│  Backend                                            │
│  PostgreSQL                                         │
│  Redis                                              │
│  Object Storage                                     │
│  TURN                                               │
│  CI/CD                                              │
│  Administration                                     │
│                                                     │
└─────────────────────────────────────────────────────┘
```

---

# 5. Out of Scope

The following are not fully controllable by Quepii:

* Physical security of the user's environment
* External cameras
* Compromised operating systems
* Hardware-level compromise outside application control
* Malicious behavior by an authorized recipient
* Compromised third-party operating systems
* ISP-level global surveillance
* Global internet routing security
* User sharing their own credentials
* User intentionally exporting content

These remain residual risks.

---

# 6. Assets

Assets are categorized by sensitivity.

---

# 7. Critical Assets

The following assets receive the highest protection.

## 7.1 E2EE Private Keys

Includes:

* Identity private keys
* Session keys
* Ratchet state
* Prekey private material
* Media encryption keys where locally stored

Compromise can result in communication confidentiality loss.

---

## 7.2 Authentication Credentials

Includes:

* Passwords
* Passkeys
* Refresh tokens
* Session credentials
* Recovery credentials
* MFA secrets

---

## 7.3 Message Plaintext

Includes:

* Text messages
* Edited messages
* Replies
* Reactions where sensitive
* Message drafts

---

## 7.4 Media Plaintext

Includes:

* Images
* Videos
* Documents
* Voice notes
* Snap content

---

## 7.5 Call Content

Includes:

* Audio
* Video
* Call-specific signaling secrets

---

# 8. High-Sensitivity Assets

Includes:

* Device identity
* Device authorization
* Conversation membership
* Connection state
* User account information
* Push tokens
* Presence information
* Last-seen information
* Security events
* IP addresses
* Device metadata
* Recovery state

---

# 9. Medium-Sensitivity Assets

Includes:

* Application preferences
* Non-sensitive analytics
* Feature flags
* Non-sensitive operational logs
* UI configuration
* Performance metrics

---

# 10. Low-Sensitivity Assets

Includes:

* Public website content
* Public documentation
* Public product information
* Public marketing assets

---

# 11. Asset Security Classification

| Asset                 | Classification | Primary Protection         |
| --------------------- | -------------- | -------------------------- |
| Identity private key  | Critical       | Secure hardware/storage    |
| Session keys          | Critical       | E2EE protocol              |
| Message plaintext     | Critical       | Endpoint-only              |
| Media plaintext       | Critical       | Endpoint-only              |
| Voice notes           | Critical       | E2EE                       |
| Call content          | Critical       | WebRTC/E2EE architecture   |
| Refresh token         | Critical       | Secure storage + rotation  |
| Password              | Critical       | Password hashing           |
| Device identity       | High           | E2EE identity verification |
| Connection state      | High           | Server authorization       |
| Conversation metadata | High           | Access control             |
| Push token            | High           | Access control             |
| IP address            | High           | Limited retention          |
| Presence              | High           | Privacy controls           |
| Security logs         | High           | Access control             |
| Public website        | Low            | HTTPS                      |

---

# 12. Actors

The threat model identifies several attacker types.

---

# 13. A1 — Opportunistic Internet Attacker

An attacker with:

* No Quepii account
* Internet access
* Ability to send requests
* Ability to inspect public traffic

Goals may include:

* Account enumeration
* Invitation brute force
* API abuse
* DoS
* Exploitation

---

# 14. A2 — Authenticated Malicious User

An attacker with a legitimate Quepii account.

Capabilities:

* API access
* Connection requests
* Message sending
* Media uploads
* Normal application functionality

Goals may include:

* Accessing another user's data
* Exploiting IDOR
* Abusing invitations
* Spamming
* Resource exhaustion

---

# 15. A3 — Malicious Connected Partner

An authorized conversation participant.

This attacker has legitimate access to content delivered to their device.

They may:

* Screenshot
* Screen record
* Copy messages
* Save media
* Photograph the screen

Quepii cannot fully prevent this.

---

# 16. A4 — Stolen Device Attacker

An attacker who physically obtains a user's device.

Capabilities depend on:

* Device lock state
* OS security
* Quepii app lock
* Biometrics
* Device compromise

---

# 17. A5 — Compromised Device Attacker

An attacker controlling the operating system or application environment.

Potential capabilities:

* Memory inspection
* Key extraction
* Screen capture
* Input capture
* Network interception
* Application instrumentation

This is outside the normal E2EE trust model.

---

# 18. A6 — Network Attacker

An attacker able to observe or manipulate network traffic.

Examples:

* Malicious Wi-Fi
* Compromised router
* Rogue access point
* Network interception

---

# 19. A7 — Backend Attacker

An attacker who compromises Quepii backend infrastructure.

Potential access:

* API servers
* Application servers
* Redis
* PostgreSQL
* Object storage
* Logs
* Internal services

---

# 20. A8 — Database Attacker

An attacker who obtains:

* Database dump
* Database credentials
* Read access
* Backup files

Goal:

* Extract messages
* Extract accounts
* Extract metadata
* Extract sessions

---

# 21. A9 — Object Storage Attacker

An attacker who obtains object-storage access.

Potential target:

* Encrypted images
* Encrypted videos
* Encrypted documents
* Encrypted voice notes
* Encrypted snaps

---

# 22. A10 — Malicious Administrator

An insider with privileged infrastructure access.

Potential capabilities:

* Database access
* Logs
* Infrastructure
* Deployment
* Configuration

Security objective:

> Administrative access should not automatically grant communication plaintext access.

---

# 23. A11 — Supply Chain Attacker

Attacker compromises:

* Dependencies
* Build system
* CI/CD
* Package registry
* Developer account
* Third-party SDK

---

# 24. A12 — Push Provider Attacker

An attacker compromising or accessing push infrastructure.

Potentially exposed:

* Push tokens
* Notification metadata
* Notification payload

The architecture must prevent plaintext message disclosure.

---

# 25. A13 — TURN Infrastructure Attacker

An attacker controlling or observing TURN infrastructure.

They should not obtain plaintext call content.

---

# 26. A14 — Automated Bot

A bot attempting:

* Registration abuse
* Login brute force
* Invitation enumeration
* API flooding
* Media upload abuse
* Resource exhaustion

---

# 27. A15 — Social Engineering Attacker

Attacker attempts to convince a user to:

* Share credentials
* Approve a device
* Accept an invitation
* Share verification information
* Install malicious software

---

# 28. Threat Severity

Threats are categorized:

### Critical

Potential catastrophic confidentiality or account compromise.

### High

Significant compromise of sensitive data or account security.

### Medium

Limited data exposure or service disruption.

### Low

Minor impact or low-probability issue.

---

# 29. Likelihood

Likelihood:

* Very High
* High
* Medium
* Low
* Very Low

Risk should be assessed using:

```text
Risk = Impact × Likelihood
```

The numeric implementation may be added later to the security risk register.

---

# 30. STRIDE Model

Quepii uses STRIDE as one threat-modeling framework.

```text
S — Spoofing
T — Tampering
R — Repudiation
I — Information Disclosure
D — Denial of Service
E — Elevation of Privilege
```

---

# 31. Spoofing Threats

Examples:

* Account impersonation
* Device impersonation
* Fake connection invitations
* Session token theft
* Call signaling spoofing

---

# 32. Tampering Threats

Examples:

* Message modification
* Media modification
* Connection-state manipulation
* API parameter modification
* WebSocket manipulation

---

# 33. Repudiation Threats

Examples:

* Disputed security actions
* Device additions
* Account recovery
* Administrative actions

Security audit events should provide sufficient operational evidence without storing private message content.

---

# 34. Information Disclosure Threats

Examples:

* Database compromise
* Plaintext logging
* Notification leakage
* IDOR
* Local device extraction
* Object storage exposure

---

# 35. Denial of Service Threats

Examples:

* API flooding
* WebSocket flooding
* Media upload abuse
* Invitation abuse
* Authentication flooding
* TURN resource exhaustion

---

# 36. Elevation of Privilege Threats

Examples:

* User → admin
* User A → User B
* Member → privileged account
* Revoked device → active device

---

# 37. System Data Flow

The primary message flow is:

```text
User A
  |
  v
Client A
  |
  | Encrypt
  v
Ciphertext
  |
  | TLS
  v
API / WebSocket
  |
  v
Backend
  |
  | Store / route ciphertext
  v
Recipient delivery
  |
  v
Client B
  |
  | Decrypt
  v
User B
```

---

# 38. Trust Boundary T1 — User Device

Boundary between:

```text
User
```

and:

```text
Quepii Application
```

Threats:

* Malware
* Screen capture
* Credential theft
* Physical access
* Malicious accessibility services

---

# 39. Trust Boundary T2 — Application / OS

Boundary between:

```text
Quepii
```

and:

```text
Android / iOS / Browser
```

Threats:

* Local extraction
* Debugging
* Root/jailbreak
* Browser extensions
* OS compromise

---

# 40. Trust Boundary T3 — Client / Internet

Threats:

* MITM
* DNS attacks
* Rogue Wi-Fi
* Traffic manipulation

Controls:

* TLS
* Certificate validation
* E2EE

---

# 41. Trust Boundary T4 — Internet / Backend

Threats:

* API abuse
* DDoS
* Authentication attacks
* Malformed requests

Controls:

* WAF where appropriate
* Rate limits
* Authentication
* Input validation

---

# 42. Trust Boundary T5 — Backend / Database

Threats:

* Credential compromise
* SQL injection
* Excessive privileges
* Database extraction

Controls:

* Private networking
* Parameterized queries
* Least privilege
* Encryption

---

# 43. Trust Boundary T6 — Backend / Object Storage

Threats:

* Public bucket exposure
* Credential compromise
* Object enumeration
* Signed URL abuse

Controls:

* Private buckets
* Scoped access
* Encrypted media
* Short-lived URLs

---

# 44. Trust Boundary T7 — Backend / Third Parties

Third parties include:

* Push providers
* TURN
* Cloud services
* Monitoring
* Crash reporting

Each integration must be treated as a separate trust boundary.

---

# 45. Attack Surface Inventory

Major attack surfaces:

```text
1. Registration
2. Login
3. Authentication recovery
4. Device registration
5. Device revocation
6. Connection invitations
7. QR codes
8. Deep links
9. REST API
10. WebSocket
11. Message delivery
12. Media upload
13. Media download
14. Social URL previews
15. WebRTC signaling
16. TURN
17. Push notifications
18. Local database
19. Mobile application
20. Web application
21. Admin panel
22. CI/CD
23. Cloud infrastructure
24. PostgreSQL
25. Redis
26. Object storage
27. Third-party dependencies
```

---

# 46. Threat ID Convention

Threats use the format:

```text
TM-XXX
```

Example:

```text
TM-001
TM-002
TM-003
```

---

# 47. Authentication Threats

## TM-001 — Credential Theft

**Severity:** Critical
**Likelihood:** High

### Attack

Attacker obtains a user's password or authentication token.

### Impact

* Account takeover
* Device registration
* Conversation access through authorized application functionality

### Mitigations

* Passkeys
* Strong password hashing
* MFA where appropriate
* Short-lived access tokens
* Refresh-token rotation
* Secure token storage
* Session revocation
* Login anomaly detection

### Residual Risk

If an attacker fully compromises account authentication and successfully adds a trusted device, they may gain access to future communication intended for that device depending on the E2EE device-authorization model.

---

# 48. TM-002 — Refresh Token Theft

**Severity:** Critical

### Attack

Attacker extracts a refresh token from:

* Device
* Browser
* Logs
* Network
* Backup

### Mitigations

* Secure storage
* Rotation
* Replay detection
* Revocation
* Device binding where appropriate
* Never log tokens

---

# 49. TM-003 — Session Fixation

**Severity:** High

### Attack

Attacker causes a victim to use an attacker-controlled session.

### Mitigations

* Regenerate sessions after authentication
* Strong session identifiers
* Session invalidation
* SameSite cookies where applicable

---

# 50. TM-004 — Account Enumeration

**Severity:** Medium

### Attack

Attacker determines whether an account exists.

### Mitigations

* Generic authentication responses
* Rate limits
* Enumeration-resistant connection flows
* Minimal public profile data

---

# 51. TM-005 — Brute Force Authentication

**Severity:** High

### Mitigations

* Rate limiting
* Progressive delays
* MFA/passkeys
* Suspicious-login detection
* Account protection

---

# 52. Connection Threats

## TM-006 — Invitation Brute Force

**Severity:** High

### Attack

Attacker guesses connection tokens.

### Mitigations

* High entropy
* Short expiration
* Single-use tokens
* Rate limiting
* Attempt limits

---

# 53. TM-007 — Invitation Replay

**Severity:** High

### Attack

Attacker reuses a previously accepted invitation.

### Mitigations

* Single-use token
* Server-side invalidation
* Expiration
* Atomic transaction

---

# 54. TM-008 — Unauthorized Connection

**Severity:** Critical

### Attack

Attacker forces a relationship between accounts.

### Mitigations

Require:

```text
Authenticated user
+
Valid invitation
+
Explicit acceptance
+
Connection eligibility
+
Atomic database operation
```

---

# 55. TM-009 — Multiple Partner Race Condition

**Severity:** High

### Attack

Two concurrent requests attempt to connect one account with multiple partners.

### Mitigations

* Database unique constraints
* Transactions
* Row locking
* Atomic state transitions

---

# 56. TM-010 — Connection State Manipulation

**Severity:** High

### Attack

Client attempts to modify connection state directly.

### Mitigations

Server-authoritative state machine.

---

# 57. Messaging Threats

## TM-011 — Plaintext Message Exposure

**Severity:** Critical

### Attack

Backend stores or logs plaintext.

### Mitigations

* Client-side E2EE
* No plaintext database fields
* Logging filters
* Secure telemetry

---

# 58. TM-012 — Ciphertext Tampering

**Severity:** High

### Attack

Attacker modifies encrypted message.

### Mitigations

* Authenticated encryption
* Protocol integrity checks
* Reject failed authentication

---

# 59. TM-013 — Message Replay

**Severity:** High

### Attack

Attacker resends previously captured ciphertext.

### Mitigations

* E2EE protocol replay protection
* Message identifiers
* Session state
* Server deduplication

---

# 60. TM-014 — Message Reordering

**Severity:** Medium

### Attack

Attacker or network causes messages to arrive out of order.

### Mitigations

* Protocol sequence handling
* Client synchronization
* Message identifiers

---

# 61. TM-015 — Message Suppression

**Severity:** Medium

### Attack

Backend attacker drops messages.

### Impact

Availability/integrity of delivery.

### Mitigations

* Delivery acknowledgements
* Retry
* Offline synchronization
* Client-visible delivery state

---

# 62. TM-016 — Message Injection

**Severity:** Critical

### Attack

Attacker injects a fake message into the conversation.

### Mitigations

* Strong E2EE authentication
* Device identity verification
* Session authentication
* Message authentication

---

# 63. TM-017 — Malicious Key Substitution

**Severity:** Critical

### Attack

A malicious server provides an attacker's public identity key instead of the real partner's key.

### Impact

Potential man-in-the-middle attack.

### Mitigations

* Device identity verification
* Safety-number-style verification
* Key-change notifications
* Optional future key transparency

---

# 64. TM-018 — Compromised Identity Key

**Severity:** Critical

### Attack

An attacker obtains a user's long-term identity private key.

### Mitigations

* Secure hardware-backed storage where available
* E2EE protocol with forward secrecy
* Device revocation
* Key rotation
* Reauthentication

### Residual Risk

Historical and future security depend on the exact E2EE protocol and compromise scenario.

---

# 65. Media Threats

## TM-019 — Plaintext Media Upload

**Severity:** Critical

### Attack

Client uploads media before encryption.

### Mitigation

Media must be encrypted locally before upload.

---

# 66. TM-020 — Public Media Bucket

**Severity:** Critical

### Attack

Attacker enumerates object URLs.

### Mitigations

* Private bucket
* Opaque object IDs
* Scoped authorization
* Encrypted objects

---

# 67. TM-021 — Media Key Exposure

**Severity:** Critical

### Attack

Attacker obtains media encryption key.

### Mitigations

* Never log keys
* Never expose keys through URLs
* Transport keys through E2EE
* Secure local storage

---

# 68. TM-022 — Malicious Media

**Severity:** High

### Attack

Attacker uploads malformed media.

### Mitigations

* Size limits
* Magic-byte validation
* Sandboxed processing
* Resource limits
* Updated media libraries

---

# 69. TM-023 — Path Traversal

**Severity:** High

### Attack

Filename manipulates filesystem path.

### Mitigations

* Never trust filenames
* Opaque storage IDs
* Path normalization
* No direct filesystem mapping

---

# 70. TM-024 — Malicious Archive

**Severity:** High

### Attack

Compressed archive causes:

* Zip bombs
* Path traversal
* Resource exhaustion

### Mitigations

* Restrict archives
* Extraction limits
* Sandboxing
* File-count limits

---

# 71. Social Link Threats

## TM-025 — SSRF Through Link Preview

**Severity:** Critical

### Attack

Attacker submits:

```text
http://169.254.169.254/
```

or another internal endpoint.

### Mitigations

* URL validation
* Private IP rejection
* DNS rebinding protection
* Redirect validation
* Timeouts
* Response limits

**Implementation status (Modules 16–20):** Server link-preview is `local_only` and does not perform outbound HTTP fetches. Client URL parsing rejects private/reserved hosts and dangerous schemes. See `docs/SOCIAL_LINK_SECURITY.md`. Push payloads omit plaintext (TM-040 mitigated at application layer via Redis outbox minimal metadata).

---

# 72. TM-026 — Malicious Redirect

**Severity:** High

### Attack

Safe-looking URL redirects to internal service.

### Mitigation

Validate every redirect destination.

---

# 73. TM-027 — Metadata Leakage Through Social Preview

**Severity:** Medium

### Attack

Preview service exposes user information through external requests.

### Mitigations

* Controlled fetching
* Privacy-aware proxy
* Avoid unnecessary user-identifying headers
* Rate limits

---

# 74. Web Threats

## TM-028 — Cross-Site Scripting

**Severity:** Critical

### Attack

Attacker injects JavaScript into web UI.

### Mitigations

* Framework escaping
* CSP
* Trusted Types where practical
* Sanitization
* No unsafe HTML

---

# 75. TM-029 — CSRF

**Severity:** High

### Attack

Malicious website triggers authenticated actions.

### Mitigations

* SameSite cookies
* CSRF tokens
* Origin validation

---

# 76. TM-030 — Clickjacking

**Severity:** Medium

### Mitigation

* CSP frame restrictions
* Appropriate browser security headers

---

# 77. TM-031 — Malicious Browser Extension

**Severity:** High

### Attack

Browser extension reads application state.

### Mitigation

Cannot be completely prevented.

Residual risk should be documented.

---

# 78. TM-032 — Browser Storage Exposure

**Severity:** High

### Attack

Sensitive tokens or keys are stored insecurely.

### Mitigations

* WebCrypto
* Secure cookie architecture
* Avoid plaintext tokens in localStorage
* Minimal persistence

---

# 79. WebSocket Threats

## TM-033 — Unauthorized WebSocket Connection

**Severity:** High

### Mitigations

* Authentication
* Device validation
* Authorization
* Token expiration

---

# 80. TM-034 — Unauthorized Conversation Subscription

**Severity:** Critical

### Attack

User subscribes to another conversation.

### Mitigation

Every subscription must be authorized server-side.

---

# 81. TM-035 — WebSocket Flooding

**Severity:** High

### Mitigations

* Connection limits
* Message-rate limits
* Payload limits
* Idle timeouts
* IP/account controls

---

# 82. Calling Threats

## TM-036 — Unauthorized Call

**Severity:** High

### Attack

Attacker initiates call to unauthorized user.

### Mitigations

* Connection authorization
* Authenticated signaling
* Call session authorization

---

# 83. TM-037 — Call Signaling Injection

**Severity:** Critical

### Attack

Attacker injects signaling messages.

### Mitigations

* Authenticated signaling
* Session identifiers
* Authorization
* Secure WebSocket

---

# 84. TM-038 — TURN Traffic Inspection

**Severity:** High

### Attack

Attacker controls TURN infrastructure.

### Mitigation

WebRTC media remains cryptographically protected.

---

# 85. TM-039 — Peer IP Exposure

**Severity:** Medium

### Threat

Direct WebRTC may reveal peer network information.

### Mitigation

Use TURN relay when peer IP privacy is required.

---

# 86. Push Notification Threats

## TM-040 — Plaintext Notification Leakage

**Severity:** High

### Attack

Push provider or lock screen reveals message content.

### Mitigation

Use generic notifications.

---

# 87. TM-041 — Push Token Theft

**Severity:** High

### Mitigations

* Protect push tokens
* Associate tokens with device
* Revoke stale tokens
* Avoid exposing tokens to clients unnecessarily

---

# 88. TM-042 — Notification Spoofing

**Severity:** Medium

### Threat

Fake notification causes phishing or user confusion.

### Mitigations

* Server-authenticated push
* Consistent notification format
* Do not place sensitive actions directly in untrusted URLs

---

# 89. Device Threats

## TM-043 — Stolen Locked Device

**Severity:** High

### Mitigations

* OS lock
* Quepii app lock
* Secure key storage
* Remote device revocation

---

# 90. TM-044 — Stolen Unlocked Device

**Severity:** Critical

### Threat

Attacker accesses an already-unlocked device.

### Mitigations

* App lock
* Biometric reauthentication
* Automatic lock
* Background privacy

### Residual Risk

An attacker controlling an unlocked trusted endpoint may access decrypted content.

---

# 91. TM-045 — Rooted/Jailbroken Device

**Severity:** Critical

### Threat

Attacker can inspect application environment.

### Mitigations

* Secure hardware
* Root/jailbreak detection
* Sensitive operation reauthentication
* Device revocation

### Residual Risk

No application-level control can fully protect a completely compromised endpoint.

---

# 92. TM-046 — Local Database Extraction

**Severity:** Critical

### Attack

Attacker extracts application database.

### Mitigation

* Local encryption
* OS-protected keys
* No unnecessary plaintext storage

---

# 93. TM-047 — Memory Extraction

**Severity:** Critical

### Threat

Attacker extracts decrypted plaintext from application memory.

### Residual Risk

Cannot be completely prevented on a compromised endpoint.

---

# 94. TM-048 — Clipboard Leakage

**Severity:** Medium

### Mitigation

Minimize clipboard use and use platform protections where available.

---

# 95. TM-049 — Screenshot

**Severity:** Medium

### Mitigation

Platform-supported screenshot restrictions where possible.

### Residual Risk

Cannot prevent external cameras.

---

# 96. TM-050 — Screen Recording

**Severity:** Medium

### Mitigation

Platform-specific protections where available.

### Residual Risk

Not universally preventable.

---

# 97. Authentication Recovery Threats

## TM-051 — Recovery Account Takeover

**Severity:** Critical

### Attack

Attacker abuses recovery mechanism.

### Mitigations

* Strong recovery authentication
* Passkeys
* MFA where appropriate
* Recovery rate limits
* Device verification

---

# 98. TM-052 — Recovery Key Leakage

**Severity:** Critical

### Mitigation

Never store plaintext recovery secrets on backend.

---

# 99. Multi-Device Threats

## TM-053 — Unauthorized Device Addition

**Severity:** Critical

### Attack

Attacker adds a device to account.

### Mitigations

* Reauthentication
* Device verification
* User notification
* Device approval
* Device list
* Revocation

---

# 100. TM-054 — Revoked Device Reconnection

**Severity:** Critical

### Attack

Previously revoked device attempts to reconnect.

### Mitigations

* Server-side revocation state
* Token invalidation
* Device identity checks
* New authorization required

---

# 101. TM-055 — Device Identity Substitution

**Severity:** Critical

### Attack

Attacker replaces legitimate device identity.

### Mitigations

* Cryptographic identity verification
* Key-change detection
* Device approval

---

# 102. Backend Threats

## TM-056 — SQL Injection

**Severity:** Critical

### Mitigations

* Parameterized queries
* ORM/query builder
* Input validation
* Least-privilege DB account

---

# 103. TM-057 — IDOR

**Severity:** Critical

### Attack

Attacker modifies object ID.

### Mitigation

Server-side object ownership validation.

---

# 104. TM-058 — Privilege Escalation

**Severity:** Critical

### Attack

Normal user gains admin privileges.

### Mitigations

* Server-side RBAC
* Separate admin authorization
* Admin MFA
* Audit logging

---

# 105. TM-059 — Mass Assignment

**Severity:** High

### Attack

Attacker submits unauthorized fields:

```json id="5r2t3k"
{
  "role": "admin"
}
```

### Mitigation

Explicit DTO/input allowlists.

---

# 106. TM-060 — Server-Side Request Forgery

**Severity:** Critical

### Mitigation

Strict outbound URL validation and network isolation.

---

# 107. TM-061 — Command Injection

**Severity:** Critical

### Attack

Malicious filename or parameter reaches shell command.

### Mitigations

* Avoid shell execution
* Safe process APIs
* Strict input validation
* Sandboxing

---

# 108. TM-062 — Unsafe Deserialization

**Severity:** Critical

### Mitigation

Use safe serializers and explicit schemas.

---

# 109. TM-063 — Sensitive Error Leakage

**Severity:** Medium

### Attack

API returns stack traces or database details.

### Mitigation

Generic production errors and secure server logs.

---

# 110. Database Threats

## TM-064 — Database Credential Theft

**Severity:** Critical

### Mitigations

* Secret manager
* Short-lived credentials where possible
* Network restrictions
* Rotation
* Audit logs

---

# 111. TM-065 — Database Dump Theft

**Severity:** Critical

### Mitigation

E2EE ciphertext + encrypted backups + restricted access.

---

# 112. TM-066 — Excessive Database Privileges

**Severity:** High

### Mitigation

Separate:

* Application role
* Migration role
* Administrative role
* Backup role

---

# 113. TM-067 — Backup Exposure

**Severity:** Critical

### Mitigation

* Encrypted backups
* Restricted access
* Separate backup credentials
* Retention policies

---

# 114. Redis Threats

## TM-068 — Redis Exposure

**Severity:** High

### Mitigations

* Private network
* Authentication
* TLS
* Firewall
* No public exposure

---

# 115. TM-069 — Redis Sensitive Data Leakage

**Severity:** High

### Mitigation

Do not store plaintext message content.

---

# 116. Object Storage Threats

## TM-070 — Bucket Misconfiguration

**Severity:** Critical

### Mitigation

* Private bucket
* Policy review
* Automated cloud security checks

---

# 117. TM-071 — Signed URL Abuse

**Severity:** High

### Mitigations

* Short expiry
* Object-level scope
* Authorization before issuance

---

# 118. TM-072 — Object Enumeration

**Severity:** High

### Mitigation

Use random opaque identifiers.

---

# 119. Infrastructure Threats

## TM-073 — Production Credential Leak

**Severity:** Critical

### Mitigations

* Secret manager
* CI secret protection
* Secret scanning
* Credential rotation

---

# 120. TM-074 — Public Database Exposure

**Severity:** Critical

### Mitigation

Database must not be directly internet-accessible.

---

# 121. TM-075 — Public Redis Exposure

**Severity:** Critical

### Mitigation

Private networking + firewall.

---

# 122. TM-076 — Container Escape

**Severity:** Critical

### Mitigations

* Non-root containers
* Minimal images
* Capability restrictions
* Runtime security
* Image scanning

---

# 123. TM-077 — Vulnerable Dependency

**Severity:** High

### Mitigations

* Dependency scanning
* Lockfiles
* Regular updates
* Security advisories

---

# 124. CI/CD Threats

## TM-078 — Malicious Build

**Severity:** Critical

### Attack

Attacker compromises CI/CD and injects malicious code.

### Mitigations

* Protected branches
* Signed commits/releases where appropriate
* Restricted CI permissions
* Build isolation
* Artifact verification
* Secret isolation

---

# 125. TM-079 — CI Secret Exposure

**Severity:** Critical

### Mitigations

* Secret manager
* Masked variables
* Short-lived credentials
* No secret printing

---

# 126. TM-080 — Dependency Supply Chain Attack

**Severity:** Critical

### Mitigations

* Dependency pinning
* Lockfiles
* Vulnerability scanning
* Package provenance where available
* Minimal dependencies

---

# 127. Insider Threats

## TM-081 — Malicious Support Employee

**Severity:** High

### Attack

Employee attempts to inspect private communication.

### Mitigation

Architecture should prevent backend plaintext access.

---

# 128. TM-082 — Malicious Administrator

**Severity:** Critical

### Mitigation

* Least privilege
* No server-side decryption keys
* Audit logging
* Admin MFA
* Access controls

---

# 129. TM-083 — Unauthorized Production Access

**Severity:** Critical

### Mitigations

* MFA
* Bastion/private access
* RBAC
* Temporary credentials
* Audit logging

---

# 130. Availability Threats

## TM-084 — API DDoS

**Severity:** High

### Mitigations

* Rate limiting
* WAF
* Load balancing
* Autoscaling
* Traffic filtering

---

# 131. TM-085 — WebSocket Exhaustion

**Severity:** High

### Mitigations

* Connection quotas
* Idle timeout
* Message limits
* Per-account rate limits

---

# 132. TM-086 — Media Upload Exhaustion

**Severity:** High

### Mitigations

* File size limits
* Account quotas
* Rate limits
* Storage quotas

---

# 133. TM-087 — TURN Resource Exhaustion

**Severity:** High

### Mitigations

* Authenticated TURN credentials
* Time-limited credentials
* Connection limits
* Bandwidth quotas

---

# 134. Threats to Privacy

## TM-088 — Metadata Profiling

**Severity:** High

### Attack

Attacker analyzes:

* Timestamps
* Message frequency
* IP addresses
* Presence
* Device activity

### Mitigations

* Metadata minimization
* Limited retention
* Avoid unnecessary logging
* Privacy-preserving defaults

---

# 135. TM-089 — Notification Preview Leakage

**Severity:** Medium

### Mitigation

Generic notifications by default.

---

# 136. TM-090 — IP Address Leakage

**Severity:** Medium

### Mitigations

* Minimize retention
* TURN when peer IP privacy is required
* Secure infrastructure logs

---

# 137. Social Engineering Threats

## TM-091 — Fake Device Verification

**Severity:** High

### Attack

Attacker convinces user to approve malicious device.

### Mitigations

* Clear device identity information
* Explicit verification
* Security warnings
* Device history

---

# 138. TM-092 — Fake Connection Invitation

**Severity:** Medium

### Mitigations

* Clear inviter identity
* Secure deep links
* Explicit acceptance
* Expiration

---

# 139. TM-093 — Phishing

**Severity:** High

### Mitigations

* Passkeys
* HTTPS
* Verified domains
* Clear authentication UI
* Avoid credential collection through arbitrary links

---

# 140. Threat Matrix

| ID     | Threat                                 | Impact   | Likelihood | Priority |
| ------ | -------------------------------------- | -------- | ---------- | -------- |
| TM-001 | Credential theft                       | Critical | High       | Critical |
| TM-008 | Unauthorized connection                | Critical | Medium     | Critical |
| TM-011 | Plaintext exposure                     | Critical | Medium     | Critical |
| TM-017 | Key substitution                       | Critical | Medium     | Critical |
| TM-019 | Plaintext media upload                 | Critical | Medium     | Critical |
| TM-020 | Public media bucket                    | Critical | Medium     | Critical |
| TM-028 | XSS                                    | Critical | Medium     | Critical |
| TM-034 | Unauthorized conversation subscription | Critical | Medium     | Critical |
| TM-040 | Plaintext push leakage                 | High     | Medium     | High     |
| TM-043 | Stolen locked device                   | High     | Medium     | High     |
| TM-045 | Rooted device                          | Critical | Low        | High     |
| TM-057 | IDOR                                   | Critical | High       | Critical |
| TM-060 | SSRF                                   | Critical | Medium     | Critical |
| TM-064 | DB credential theft                    | Critical | Medium     | Critical |
| TM-070 | Public object storage                  | Critical | Medium     | Critical |
| TM-078 | Malicious build                        | Critical | Low        | Critical |
| TM-081 | Malicious support employee             | High     | Low        | High     |
| TM-088 | Metadata profiling                     | High     | Medium     | High     |
| TM-093 | Phishing                               | High     | High       | High     |

---

# 141. Attack Tree — Account Takeover

```text
Account Takeover
        |
        +── Credential Theft
        |      |
        |      +── Phishing
        |      +── Malware
        |      +── Password Reuse
        |
        +── Token Theft
        |      |
        |      +── Local Storage
        |      +── Browser Compromise
        |      +── Logs
        |
        +── Recovery Abuse
        |      |
        |      +── Weak Recovery
        |      +── Social Engineering
        |
        +── Device Addition
               |
               +── Stolen Session
               +── Fake Verification
```

---

# 142. Attack Tree — Message Disclosure

```text
Message Disclosure
        |
        +── Endpoint Compromise
        |      |
        |      +── Malware
        |      +── Root/Jailbreak
        |      +── Unlocked Device
        |
        +── Server Compromise
        |      |
        |      +── Database
        |      +── Logs
        |      +── Backups
        |
        +── Network Attack
        |      |
        |      +── MITM
        |      +── Rogue Wi-Fi
        |
        +── Recipient
               |
               +── Screenshot
               +── Screen Recording
               +── External Camera
```

E2EE primarily mitigates the server and network branches.

---

# 143. Attack Tree — Media Disclosure

```text
Media Disclosure
        |
        +── Plaintext Upload
        |
        +── Object Storage
        |      |
        |      +── Public Bucket
        |      +── Credential Theft
        |
        +── Media Key Theft
        |
        +── Local Device
               |
               +── Cache
               +── Gallery Export
               +── Screenshot
```

---

# 144. Attack Tree — Unauthorized Partner Connection

```text
Unauthorized Connection
        |
        +── Guess Invitation
        |
        +── Replay Invitation
        |
        +── Steal Invitation
        |
        +── API Authorization Bypass
        |
        +── Race Condition
        |
        +── Session Compromise
```

---

# 145. Attack Tree — Backend Compromise

```text
Backend Compromise
        |
        +── Application Vulnerability
        |      |
        |      +── RCE
        |      +── SQL Injection
        |      +── SSRF
        |
        +── Credential Theft
        |
        +── CI/CD Compromise
        |
        +── Cloud Misconfiguration
        |
        +── Insider
```

---

# 146. Threat Mitigation Architecture

```text
                         ATTACKER
                            |
          ┌─────────────────┼─────────────────┐
          |                 |                 |
          v                 v                 v
       Network            API              Endpoint
          |                 |                 |
         TLS          Auth + RBAC      Secure Storage
          |          Rate Limiting     Biometrics
          |          Validation        E2EE
          |                 |                 |
          └─────────────────┼─────────────────┘
                            |
                            v
                       Backend
                            |
          ┌─────────────────┼─────────────────┐
          |                 |                 |
          v                 v                 v
      PostgreSQL          Redis         Object Storage
          |                 |                 |
      Encryption       Isolation       Private Bucket
          |                 |                 |
          └─────────────────┼─────────────────┘
                            |
                            v
                       Monitoring
                            |
                            v
                     Incident Response
```

---

# 147. Security Control Categories

Quepii controls are grouped into:

## Preventive

* E2EE
* Authentication
* Authorization
* Input validation
* Secure storage
* Network isolation

## Detective

* Security logging
* Anomaly detection
* Dependency scanning
* Audit logs

## Corrective

* Device revocation
* Session revocation
* Key rotation
* Credential rotation
* Incident response

## Deterrent

* Rate limiting
* Account lockout
* Abuse controls
* Security warnings

---

# 148. Threat Lifecycle

Every security threat follows:

```text
Identify
   ↓
Assess
   ↓
Mitigate
   ↓
Test
   ↓
Monitor
   ↓
Review
```

Threats must be reassessed when architecture changes.

---

# 149. Security Review Triggers

A new threat-model review is required when:

* E2EE protocol changes
* Authentication changes
* Recovery changes
* New platform is added
* New third-party service is added
* New media type is added
* New backend service is added
* Database schema changes security boundaries
* New admin functionality is introduced
* New analytics collection is introduced
* New WebRTC behavior is introduced
* New cloud infrastructure is introduced

---

# 150. Feature Threat Modeling Template

Every new feature should document:

```text
Feature:
Owner:
Date:

Data processed:

Trusted components:

Untrusted components:

Authentication:

Authorization:

Encryption:

Storage:

External services:

Threats:

Mitigations:

Residual risks:

Security tests:

Approval:
```

---

# 151. Security Testing Requirements

Each critical threat must have a corresponding test.

Examples:

```text
TM-008 → Unauthorized connection test
TM-017 → Key substitution test
TM-020 → Object storage access test
TM-034 → WebSocket authorization test
TM-057 → IDOR test
TM-060 → SSRF test
TM-070 → Bucket exposure test
TM-078 → CI/CD security test
```

---

# 152. Automated Security Tests

CI should include:

* Dependency scanning
* Secret scanning
* SAST
* Container scanning
* API tests
* Authorization tests
* Unit security tests
* E2EE protocol tests

---

# 153. Dynamic Security Testing

Pre-production should include:

* DAST
* API fuzzing
* Authentication testing
* Authorization testing
* WebSocket testing
* File-upload testing
* SSRF testing

---

# 154. Manual Penetration Testing

Before production launch, conduct manual testing of:

* Authentication
* Connection system
* Messaging
* Media
* Device management
* Web application
* Admin interface
* API
* WebSocket
* Cloud configuration

---

# 155. E2EE Security Testing

Tests must verify:

```text
Client A
   |
   | Encrypt
   v
Ciphertext
   |
   v
Backend
   |
   | Cannot decrypt
   |
   v
Client B
   |
   | Decrypt
   v
Plaintext
```

The test must demonstrate that backend compromise alone does not reveal plaintext.

---

# 156. Security Regression Testing

Every security vulnerability discovered must produce:

1. Fix
2. Regression test
3. Threat-model update if required
4. Documentation update if required

---

# 157. Severity Escalation

A vulnerability should be escalated if it affects:

* E2EE confidentiality
* Private keys
* Authentication
* Account takeover
* Cross-user access
* Device authorization
* Admin privileges
* Private media
* Production secrets

---

# 158. Residual Risk — Endpoint Compromise

### Risk

A compromised device can access decrypted content.

### Status

Accepted architectural limitation.

### Mitigation

* Secure storage
* Biometrics
* App lock
* Device revocation
* OS security
* Root/jailbreak detection

---

# 159. Residual Risk — Malicious Recipient

### Risk

A recipient can intentionally copy communication.

### Status

Accepted.

### Mitigation

* Screenshot protections where possible
* Snap expiration
* User warnings

These are not absolute controls.

---

# 160. Residual Risk — Metadata Analysis

### Risk

Even E2EE may leave metadata.

### Status

Partially mitigated.

### Mitigation

* Data minimization
* Retention limits
* Reduced logging
* Privacy-preserving architecture

---

# 161. Residual Risk — Availability

### Risk

A compromised or overloaded backend can disrupt delivery.

### Status

Accepted.

### Mitigation

* Retries
* Offline queue
* Redundancy
* Monitoring
* Backups
* Autoscaling

E2EE protects confidentiality, not availability.

---

# 162. Residual Risk — Push Infrastructure

### Risk

Push services remain third-party dependencies.

### Mitigation

Send only minimal notification data.

---

# 163. Residual Risk — Web Browser

### Risk

The browser environment is less controlled than a native application.

### Mitigation

* WebAuthn
* CSP
* HTTPS
* Secure cookies
* WebCrypto
* Minimal local persistence

---

# 164. Residual Risk — Social Engineering

### Risk

Users may approve malicious actions.

### Mitigation

* Clear security UX
* Device verification
* Warnings
* Passkeys
* Security education

---

# 165. Residual Risk — Insider

### Risk

Infrastructure administrators may access metadata.

### Mitigation

* Least privilege
* Audit logs
* No backend E2EE private keys
* Restricted production access

---

# 166. Security Invariants

The following invariants must never be violated.

## INV-001

The backend must not require message plaintext.

## INV-002

Private E2EE keys must not be uploaded as plaintext.

## INV-003

Unauthorized users must never access another user's conversation.

## INV-004

A connected account must not have a second active partner.

## INV-005

Media must be encrypted before storage.

## INV-006

Revoked devices must not remain authorized.

## INV-007

Push notifications must not expose private message plaintext.

## INV-008

Security-sensitive operations must be server-authorized.

## INV-009

Security secrets must never be logged.

## INV-010

Failed cryptographic authentication must result in rejection.

---

# 167. Security Failure Behavior

Quepii must fail closed.

Examples:

```text
Invalid authentication
       ↓
Reject

Invalid authorization
       ↓
Reject

Invalid invitation
       ↓
Reject

Expired session
       ↓
Reject

Invalid ciphertext
       ↓
Reject

Invalid media authentication
       ↓
Reject

Unknown device
       ↓
Reject

Key verification failure
       ↓
Warn / reject based on protocol policy
```

Do not silently downgrade security.

---

# 168. Security Anti-Patterns

The following designs are prohibited.

### Backend Decryption

```text
Client → Server → decrypt → recipient
```

### Plaintext Media Storage

```text
Client → Object Storage
```

### Client-only Authorization

```text
if (client says allowed)
```

### Hardcoded Secrets

```text
API_KEY = "..."
```

### Public Private Data

```text
public-bucket/private-message.jpg
```

### Plaintext Logging

```text
logger.info(message.text)
```

### Custom Cryptography

```text
myEncryptionAlgorithm()
```

---

# 169. Security Architecture Requirement

Every Quepii service must answer:

> "What happens if this service is fully compromised?"

For each service, document:

* Data accessible
* Data not accessible
* Keys accessible
* Keys not accessible
* Potential attack impact
* Recovery procedure

---

# 170. Compromise Impact Matrix

| Component Compromised |       Plaintext Messages |          Media Plaintext |         Metadata |      Account Access |
| --------------------- | -----------------------: | -----------------------: | ---------------: | ------------------: |
| API server            | Should not be accessible | Should not be accessible |              Yes |         Potentially |
| PostgreSQL            | Should not be accessible | Should not be accessible |              Yes |                Some |
| Redis                 | Should not be accessible | Should not be accessible |             Some |     Temporary state |
| Object storage        |                       No |                       No |             Some |                  No |
| Push provider         |                       No |                       No |             Some |                  No |
| TURN                  |                       No |                       No | Network metadata |                  No |
| Client device         |          Potentially yes |          Potentially yes |              Yes |         Potentially |
| Admin panel           |                       No |                       No |              Yes | Privileged metadata |

---

# 171. Threat Prioritization

The highest-priority security areas for Quepii are:

1. E2EE implementation
2. Identity/key management
3. Account authentication
4. Device authorization
5. Authorization/IDOR
6. Connection invariant enforcement
7. Media encryption
8. Object-storage security
9. Recovery security
10. Web security
11. API security
12. CI/CD security
13. Endpoint protection
14. Metadata minimization
15. Incident response

---

# 172. Pre-Production Security Gate

Before production launch:

```text
[ ] E2EE protocol finalized
[ ] Cryptography reviewed
[ ] Private keys protected
[ ] Device verification implemented
[ ] Authentication hardened
[ ] Recovery reviewed
[ ] Authorization tests complete
[ ] IDOR tests complete
[ ] Connection race tests complete
[ ] Media encryption verified
[ ] Object storage private
[ ] WebSocket authorization verified
[ ] WebRTC signaling secured
[ ] Push notifications sanitized
[ ] SSRF protection verified
[ ] File upload security verified
[ ] Rate limits active
[ ] Secrets externalized
[ ] Database private
[ ] Redis private
[ ] CI/CD secured
[ ] Dependencies scanned
[ ] Containers scanned
[ ] Logs reviewed
[ ] Crash reporting reviewed
[ ] Penetration testing completed
[ ] Incident response documented
[ ] Backup recovery tested
```

---

# 173. Production Security Gate

Production deployment requires:

```text
Security review
      +
Code review
      +
Automated security tests
      +
Manual penetration testing
      +
Infrastructure review
      +
Cryptography review
      +
Threat-model review
```

---

# 174. Security Ownership

Each security area should have an explicit owner.

| Area                | Owner                 |
| ------------------- | --------------------- |
| E2EE                | Security/Crypto Owner |
| Authentication      | Backend/Security      |
| Authorization       | Backend               |
| Mobile security     | Mobile                |
| Web security        | Web                   |
| Infrastructure      | DevOps                |
| Cloud               | DevOps/Security       |
| Database            | Backend/DB            |
| Incident response   | Security/Operations   |
| Dependency security | Engineering           |
| Privacy             | Product/Security      |

---

# 175. Security Review Frequency

Threat modeling should be reviewed:

* Before MVP production
* Before major architecture changes
* Before new platforms
* Before new cryptographic protocols
* After major security incidents
* After critical vulnerabilities
* At least periodically during active development

---

# 176. Security Change Management

Any change affecting:

* Authentication
* Authorization
* Encryption
* Device identity
* Key management
* Data storage
* Network architecture
* Recovery
* Third-party integrations

must receive a security review.

---

# 177. Final Threat Model

The Quepii threat model can be summarized as:

```text
                        THREATS
                           |
       ┌───────────────────┼───────────────────┐
       |                   |                   |
       v                   v                   v
   ENDPOINT             NETWORK             SERVER
       |                   |                   |
       |                   |                   |
 Malware               MITM                 RCE
 Root/Jailbreak        Wi-Fi                SQLi
 Stolen Device         DNS                  SSRF
 Browser Attack        Traffic             IDOR
       |                   |                   |
       └───────────────────┼───────────────────┘
                           |
                           v
                    SECURITY CONTROLS
                           |
        ┌──────────────────┼──────────────────┐
        |                  |                  |
       E2EE           Authentication      Authorization
        |                  |                  |
 Secure Storage       Device Trust       Rate Limiting
        |                  |                  |
        └──────────────────┼──────────────────┘
                           |
                           v
                    MONITORING
                           |
                           v
                 INCIDENT RESPONSE
```

---

# 178. Core Security Assumption

The strongest security boundary in Quepii is:

```text
AUTHORIZED ENDPOINT
```

not:

```text
BACKEND
```

Therefore:

```text
                CLIENT A
                   |
              Encrypt here
                   |
                   v
             ┌───────────┐
             │  INTERNET │
             └─────┬─────┘
                   |
                   v
             ┌───────────┐
             │  SERVER   │
             │           │
             │ Ciphertext│
             └─────┬─────┘
                   |
                   v
             ┌───────────┐
             │ CLIENT B  │
             │           │
             │ Decrypt   │
             └───────────┘
```

---

# 179. Final Security Rule

For every new Quepii feature, the engineering team must ask:

> **"If the backend, database, object storage, or network were compromised tomorrow, would this feature expose private communication plaintext?"**

If the answer is **yes**, the feature requires security redesign or an explicitly documented exception.

---

# 180. Final Threat Model Statement

Quepii's security model assumes that sophisticated attackers may compromise individual infrastructure components.

The architecture therefore seeks to ensure that:

```text
Network compromise
        ↓
Ciphertext

Database compromise
        ↓
Ciphertext + limited metadata

Object storage compromise
        ↓
Encrypted media

Push provider compromise
        ↓
Minimal notification metadata

Redis compromise
        ↓
Ephemeral operational data

Backend compromise
        ↓
Ciphertext + operational metadata

Endpoint compromise
        ↓
Potential plaintext exposure
```

The final category is fundamentally different because the endpoint is where legitimate decryption occurs.

Therefore the security architecture prioritizes:

1. **Strong endpoint protection**
2. **Established E2EE**
3. **Cryptographic identity verification**
4. **Strict server authorization**
5. **Minimal metadata**
6. **Encrypted media**
7. **Secure device lifecycle**
8. **Secure authentication and recovery**
9. **Infrastructure isolation**
10. **Continuous security testing**

The objective is not to claim that Quepii is impossible to compromise.

The objective is to make compromise:

* harder,
* narrower in scope,
* less useful to an attacker,
* detectable where possible,
* recoverable,
* and unable to automatically expose all private communication.

---

# 181. Relationship to Other Security Documents

The security documentation hierarchy is:

```text
PRODUCT_SPEC.md
       |
       v
SECURITY_MODEL.md
       |
       +-------------------+
       |                   |
       v                   v
THREAT_MODEL.md     CRYPTOGRAPHY_SPEC.md
       |                   |
       |                   v
       |            Exact E2EE design
       |
       +---------+---------+----------+
                 |         |
                 v         v
          DATABASE_SPEC  API_SPEC
                 |         |
                 +----+----+
                      |
                      v
             SECURITY_TEST_PLAN.md
                      |
                      v
             DEPLOYMENT_SECURITY.md
                      |
                      v
              INCIDENT_RESPONSE.md
```

`THREAT_MODEL.md` identifies what can go wrong.

`SECURITY_MODEL.md` defines the security architecture.

`CRYPTOGRAPHY_SPEC.md` must define exactly how the cryptographic system works.

`SECURITY_TEST_PLAN.md` must prove that the implemented system actually satisfies these requirements.

---

# 182. Final Principle

> **Assume breach. Minimize trust. Encrypt at the endpoint. Authorize every request. Protect every key. Minimize metadata. Detect abuse. Recover quickly.**

This principle should remain the foundation of Quepii's security architecture.
