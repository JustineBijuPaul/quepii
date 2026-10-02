# Module 75 — API Security Hardening

## Status

| Control | Status |
|---------|--------|
| Bearer JWT + session/device checks | **IMPLEMENTED** |
| Couple/resource authorization | **IMPLEMENTED** (messages/media/calls/avatar) |
| Zod input validation | **IMPLEMENTED** on write routes |
| Global + route rate limits | **IMPLEMENTED** (auth/TURN/password/profile; global in-process) |
| Safe error contract (no stacks) | **IMPLEMENTED** |
| Helmet / CORS / nosniff / no-store | **IMPLEMENTED** |
| IDOR tests (media PUT/DELETE/avatar) | **IMPLEMENTED** (extended) |
| Redis-backed global rate limit | **PARTIAL** (multi-instance gap) |
| `pnpm audit` remediation | **PARTIAL** — advisories documented, not all upgraded |

## Route inventory (summary)

Protected routes use `requireAuth` unless noted. High-risk routes use stricter rate limits.

| Method | Route | Auth | Couple | Notes |
|--------|-------|------|--------|-------|
| POST | `/v1/auth/*` | Mixed | No | Auth RL |
| GET/PATCH | `/v1/me`, `/v1/me/profile` | Yes | No | Profile RL |
| * | `/v1/me/avatar/*` | Yes | No* | *Partner download via media authz |
| * | `/v1/media/*` | Yes | Yes† | †Owner or same connection |
| POST | `/v1/messages` | Yes | Yes | Conversation membership |
| * | `/v1/calls/*` | Yes | Yes | Active connection |
| GET | `/v1/calls/turn-credentials` | Yes | Yes | Redis RL + HMAC |
| GET | `/health`, `/v1/health/metrics` | No | — | Privacy-safe metrics |

Full enumeration: `rg "app\\.(get\|post\|put\|patch\|delete)" apps/api/src/modules --glob '**/routes.ts'`.

## Dependency audit (local)

`pnpm audit --prod` reports multiple advisories (including Next.js low/moderate and transitive AWS XML parser). Upgrade path: bump `next` to patched ≥15.5.16 when compatible with Expo/web stack; bump AWS SDK chain for `fast-xml-parser`. Not auto-applied in this module to avoid unrelated breakage.

## Evidence

- `apps/api/src/middleware/auth.ts`, `shared/errors.ts`, `main.ts`
- `apps/api/tests/security/modules-73-77.test.ts`
- Prior suites: `modules-26-30`, `sync-media-snaps`, `auth-account`, `modules-68-72`
