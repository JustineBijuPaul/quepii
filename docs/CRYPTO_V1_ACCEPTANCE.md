# Cryptography v1 acceptance

**Date:** 2026-10-09  
**Status:** Accepted for the shipping product until Gate 1

Quepii messages use protocol `quepii-x3dh-symmetric-v1`:

```text
X3DH (Ed25519 / X25519) + HKDF-SHA256 + AES-256-GCM + symmetric ratchet
```

This is implemented in `packages/crypto/src/sessions/x3dh.ts`. The unit test “Module 70 Double Ratchet is BLOCKED (Gate 1)” must keep passing.

Full Signal Double Ratchet (DH ratchet and post-compromise security) is not implemented. A custom ratchet will not be added. The next step, if the product requires Signal-class forward secrecy after a key leak, is a reviewed libsignal-compatible library on web and mobile together.

Until that library is integrated, do not describe Quepii as Signal, Double Ratchet, or post-compromise secure.
