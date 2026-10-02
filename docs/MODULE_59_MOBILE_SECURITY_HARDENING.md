# Module 59 — Mobile Security Hardening

**Status:** PARTIAL (audit + inventory PASS; cert pinning BLOCKED/deferred)  
**Updated:** 2026-10-02

## Attack-surface inventory (summary)

| Surface | Finding | Status |
|---------|---------|--------|
| Tokens | SecureStore; coordinated refresh; not in URLs | PASS |
| Deep links | `parseSafeDeepLink` allowlist; invite token only | PASS |
| Cleartext | `usesCleartextTraffic: false` | PASS |
| WebViews | None found | PASS |
| Clipboard | Invite token copy only (user-initiated) | PASS |
| Permissions | Camera/mic/photos/biometric — feature-justified | PASS |
| Debug bypasses | None found in lock/auth | PASS |
| Logging | Root error logs name only; no tokens/plaintext | PASS |
| Cert pinning | Not implemented | BLOCKED (documented residual) |

## Storage classification

`apps/mobile/src/lib/storage-security-inventory.ts` + unit test asserting SECRET/CRYPTOGRAPHIC → SecureStore.

## Residual risks (documented)

Rooted/jailbroken devices, malware, OS compromise, external cameras, and screen recording remain outside app guarantees. Privacy shield / FLAG_SECURE reduce accidental exposure only.

## Remaining

- Certificate pinning (product decision + pin rotation ops)
- Device-level release build secret scan in CI
