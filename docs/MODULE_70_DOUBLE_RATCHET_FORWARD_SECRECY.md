# Module 70 — Double Ratchet / Forward Secrecy

## Status: **BLOCKED** (Gate 1)

| Claim | Reality |
|-------|---------|
| Full Signal Double Ratchet (DH + symmetric) | **BLOCKED** — not implemented |
| X3DH + symmetric-key ratchet (v1) | **IMPLEMENTED** (Noble) |
| Custom DH ratchet | **FORBIDDEN** — not created |
| Forward secrecy (symmetric chain advance) | **PARTIAL** — message keys derived per message; no DH ratchet PCS |
| Post-compromise security | **NOT PROVIDED** by v1 |

## Gate 1 decision

`CRYPTOGRAPHY_SPEC.md` Gate 1 requires a mature, reviewed library with:

* Web + React Native / Expo support
* Durable session serialization interoperability
* Licensing compatible with Quepii
* Security maintenance

No such dependency is integrated today. Inventing a Double Ratchet would violate the non-negotiable rule **never invent cryptography**.

## Protocol registry

See `packages/crypto/src/protocol/registry.ts`:

* **v1** `quepii-x3dh-symmetric-v1` — `CURRENT`
* **v2** `quepii-double-ratchet-v2` — `UNSUPPORTED` / blocked pending Gate 1

```ts
import { doubleRatchetStatus } from "@quepii/crypto";
// { status: "BLOCKED", gate: "CRYPTOGRAPHY_SPEC Gate 1 ..." }
```

## What would unblock Module 70

1. Select and vendor a libsignal-compatible stack for all clients.
2. Pass Gate 1 review (versions, advisories, license).
3. Implement v2 session format + migration (Module 71).
4. Adversarial tests for DH ratchet, skipped keys, PCS claims matching the library.

Until then, messaging continues on **v1** with honest capability flags (`double_ratchet_dh: false`).
