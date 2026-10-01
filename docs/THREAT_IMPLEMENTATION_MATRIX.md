# Threat Implementation Matrix

Major threats from `THREAT_MODEL.md` mapped to controls.

| Threat | Preventive control | Detection | Mitigation | Test | Residual risk |
|--------|-------------------|-----------|------------|------|---------------|
| Server DB theft exposes messages | E2EE ciphertext only in PG | Integrity monitoring / backups encrypted (ops) | Keys never on server | integration asserts no plaintext fields | Metadata still exposed |
| Object storage theft | Encrypt-before-upload (client); private buckets | Access logs | Short-lived URLs (pending) | crypto media unit | Media API incomplete |
| Stolen refresh token | Hash at rest, rotation, reuse detection | `auth.refresh_reuse_detected` event | Revoke session | security test | XSS can still steal web tokens (interim storage) |
| Stolen access token | Short TTL, device/session bind | Session revoke | Logout / logout-all | security | Window until expiry |
| Device compromise | OS secure storage; app lock (pending) | New device security events | Remote revoke | device revoke API | Endpoint malware out of scope |
| Impersonate device ID | Auth binds sender_device_id to session device | — | Reject mismatch | message service checks | — |
| IDOR conversation/messages | Object-level authz | 403 responses | Deny | integration IDOR | — |
| Invite brute force | High entropy tokens + rate limit | Rate limit metrics | Expire/revoke | security invite test | Need per-IP invite limits |
| Concurrent double-partner | DB unique + transactions | Constraint violations | Fail one request | concurrency test | — |
| Message replay | Protocol ratchet (pending) + idempotency | Dup key | Reject/idempotent | idempotency test | Crypto replay pending libsignal |
| Ciphertext tampering | AEAD on client; hash stored server-side | Decrypt fail client | Fail closed | crypto unit | Server cannot authenticate ratchet headers yet |
| WS unauthorized | Auth before hub add | Close 4401 | Disconnect | manual | Query token leakage risk |
| Account enumeration | Uniform login errors | — | — | security | Register 409 may still leak email existence |
| Insider admin reads chats | No plaintext; no admin viewer | Audit events | Least privilege | policy | Metadata access residual |
| Push content leak | Generic copy only (spec) | — | — | — | Not implemented |
| Call signaling abuse | Authz on connection (pending calls) | Rate limits | Reject | — | Calls not built |
| Malicious media | Encrypt + type/size validation (pending) | — | — | — | Media API pending |

## Residual risk summary

Quepii reduces trust in infrastructure for **content confidentiality** via E2EE, but **metadata**, **endpoint compromise**, and **incomplete libsignal integration** remain material residual risks. Absolute security is not claimed.
