# Quepii — Production Environment Variable Inventory

**Title:** Environment variable inventory  
**Purpose:** Catalog configuration for Modules 41 production readiness.  
**Scope:** Variables consumed by API, worker, web, mobile, CI.  
**Last reviewed:** 2026-10-01  
**Source of truth:** `packages/config/src/index.ts`, `.env*.example`, admin bootstrap, CI workflows  
**Implementation status:** NEEDS_PERFECTION  
**Known limitations:** Push/email provider vars are optional until adapters are wired; OCI Vault binding is ops-owned.

Secrets must never be committed. Values below are purposes only.

---

## Environment separation

| Env | Purpose | Secrets |
| --- | ------- | ------- |
| `development` | Local docker-compose | Local-only weak secrets OK if not production-like |
| `test` / `.env.test` | Automated suites | CI-only secrets (`ci-only-*`) |
| `staging` | Pre-prod | Unique secrets; production-like validation in `loadConfig` |
| `production` | Live | Unique secrets ≥48-char JWT; no wildcard CORS; no debug logs |

`loadConfig` fails closed for staging/production on weak JWT, `CORS_ORIGINS=*`, and debug log levels.

---

## Inventory

| Name | Purpose | Req/Opt | Secret? | Consumer | Default / notes | Rotation |
| ---- | ------- | ------- | ------- | -------- | --------------- | -------- |
| `NODE_ENV` | Runtime mode | Req | No | all | `development` | n/a |
| `APP_NAME` | Service name | Opt | No | api | `quepii` | n/a |
| `APP_URL` | Web origin | Req | No | api/web | — | DNS change |
| `API_URL` | Internal API URL | Req | No | clients | — | DNS change |
| `API_PUBLIC_URL` | Public API | Req | No | clients | — | DNS change |
| `DATABASE_URL` | Postgres DSN | Req | **Yes** | api/worker | — | Rotate DB password + update Vault |
| `REDIS_URL` | Redis DSN | Req | **Yes** | api/worker | — | Rotate AUTH |
| `JWT_ACCESS_SECRET` | Access token HMAC | Req | **Yes** | api | min 32; prod ≥48 | Rotate → invalidates sessions |
| `JWT_ISSUER` | JWT iss | Opt | No | api | `quepii` | Coordinate clients |
| `JWT_AUDIENCE` | User JWT aud | Opt | No | api | `quepii-api` | Coordinate; admin uses `quepii-admin` |
| `ACCESS_TOKEN_TTL_SECONDS` | Access TTL | Opt | No | api | 900 | Ops tune |
| `REFRESH_TOKEN_TTL_SECONDS` | Refresh TTL | Opt | No | api | 2592000 | Ops tune |
| `S3_ENDPOINT` | Object storage | Req | No | api/worker | — | Endpoint change |
| `S3_REGION` | Region | Req | No | api | — | — |
| `S3_BUCKET` | Bucket | Req | No | api | — | — |
| `S3_ACCESS_KEY_ID` | Storage key | Req | **Yes** | api/worker | — | Rotate key |
| `S3_SECRET_ACCESS_KEY` | Storage secret | Req | **Yes** | api/worker | — | Rotate key |
| `S3_FORCE_PATH_STYLE` | Path-style S3 | Opt | No | api | false in prod | — |
| `MEDIA_STORAGE` | `local`\|`s3` | Opt | No | api | `s3` | local never in prod |
| `MEDIA_LOCAL_DIR` | Local dir | Opt | No | api | — | — |
| `MEDIA_*_BYTES` | Size limits | Opt | No | api | see config | Tune |
| `MEDIA_UPLOAD_URL_TTL_SECONDS` | Signed URL TTL | Opt | No | api | 900 | Tune |
| `SNAP_DEFAULT_TTL_SECONDS` | Snap TTL | Opt | No | api | 86400 | Product |
| `CORS_ORIGINS` | Allowlist CSV | Req | No | api | no `*` in prod | App origins |
| `RATE_LIMIT_*` | Global RL | Opt | No | api | 120/min | Tune |
| `AUTH_RATE_LIMIT_*` | Auth RL | Opt | No | api | 20/min | Tune |
| `INVITE_TTL_SECONDS` | Invite TTL | Opt | No | api | 600 | Product |
| `VERIFY_CODE_TTL_SECONDS` | Verify TTL | Opt | No | api | 600 | Product |
| `REQUIRE_EMAIL_VERIFICATION` | Gate login | Opt | No | api | auto-on staging/prod | Product |
| `LOG_LEVEL` | Pino level | Opt | No | api | `info`; not debug in prod | — |
| `STUN_URLS` / `TURN_*` | WebRTC | Opt | TURN yes | api | empty → limited NAT | Rotate TURN |
| `FCM_*` / `APNS_*` / `VAPID_*` | Push | Opt | **Yes** | worker | empty → outbox only | Provider rotate |
| `ADMIN_BOOTSTRAP_EMAIL` | First admin | Opt | No | api | empty = skip | Disable after bootstrap |
| `ADMIN_BOOTSTRAP_PASSWORD` | First admin | Opt | **Yes** | api | ≥16 chars | Rotate immediately |
| `PORT` | Listen port | Opt | No | api | 3001 | — |
| `EXPO_PUBLIC_API_URL` | Mobile API | Opt | No | mobile | public URL | — |
| `NEXT_PUBLIC_APK_DOWNLOAD_URL` | APK link | Opt | No | web | public | — |
| `OCI_SSH_KEY` | CI APK publish | CI secret | **Yes** | GH Actions | never in repo | Rotate SSH |

---

## Secret management requirements (production)

| Control | Status |
| ------- | ------ |
| No secrets in git | PASS (examples empty; gitleaks in CI) |
| OCI Vault / sealed secrets | NOT VERIFIED (ops) |
| Separate backup credentials | Documented requirement; NOT VERIFIED in live OCI |
| Least-privilege runtime IAM | NOT VERIFIED (empty Terraform) |
| Rotation procedure | Documented here; drills ops-owned |

---

## Consumers map

```text
API/Worker  ← DATABASE_URL, REDIS_URL, JWT_*, S3_*, RATE_*, TURN_*, ADMIN_BOOTSTRAP_*
Web         ← NEXT_PUBLIC_*, API_URL (build-time)
Mobile      ← EXPO_PUBLIC_API_URL
CI          ← synthetic test secrets + GITHUB_TOKEN + OCI_SSH_KEY (android)
```
