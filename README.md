# Quepii

Privacy-first, end-to-end encrypted, two-person communication for Android, iOS, and Web.

A Quepii account can have **exactly one active connected partner**. Clients encrypt private content; the backend authenticates, authorizes, routes, and stores ciphertext and minimal metadata.

**Launch status (2026-10-09):** not ready for a public launch. A small trusted beta is possible with stated limits. See `docs/PRODUCTION_READINESS_MASTER_AUDIT.md`. Shipping crypto is X3DH plus a symmetric ratchet. Full Double Ratchet is not implemented. The live server stores media on a local disk, not a managed object store.

## Architecture

```text
Trusted endpoints (Web / Mobile)
  encrypt / decrypt / keys / biometrics
            │ E2EE ciphertext
            ▼
Quepii API (REST + WebSocket)
  auth · devices · connections · routing · sync
            │
   ┌────────┼────────┐
   ▼        ▼        ▼
PostgreSQL Redis   Media volume (ciphertext; live OCI uses local disk)
```

See `docs/ARCHITECTURE.md` and the normative specs under `docs/`.

## Repository structure

```text
apps/api apps/web apps/mobile apps/worker
packages/{types,validation,config,crypto,protocol,api-client,shared,ui}
database/migrations
infrastructure/
docs/
```

## Branching

| Branch | Role |
| ------ | ---- |
| `dev` | Default. All day-to-day development and Dependabot PRs. |
| `main` | Stable. Merge from `dev` only when CI is green and the change is ready. |

```bash
git checkout dev
# …work, commit, push…
# when ready:
git checkout main && git merge --ff-only dev && git push origin main
```

## Development setup

Requirements: Node 22+, pnpm 10+, Docker.

```bash
cp .env.development.example .env
docker compose up -d
pnpm install
pnpm db:migrate
pnpm --filter @quepii/api dev    # :3001
pnpm --filter @quepii/web dev    # :3000
```

Optional: `pnpm --filter @quepii/worker dev`

## Environment variables

Templates:

- `.env.example`
- `.env.development.example`
- `.env.test.example`
- `.env.production.example`

Never commit real `.env` files or secrets. Production boot fails if mandatory config is missing/weak.

## Running tests

```bash
pnpm --filter @quepii/crypto test
pnpm typecheck
# with API + docker up:
pnpm --filter @quepii/api test:integration
pnpm --filter @quepii/api test:security
pnpm smoke                 # health/ready
pnpm smoke:full            # + ephemeral register (SMOKE_ALLOW_REGISTER=1)
pnpm backup:restore-verify -- .backups/<dump>

# Admin (Module 36): set ADMIN_BOOTSTRAP_EMAIL / ADMIN_BOOTSTRAP_PASSWORD (>=16 chars)
# in .env before first API start to create the initial SUPER_ADMIN when admin_accounts is empty.
# See docs/ADMIN_OPERATIONS.md, docs/FINAL_AUDIT_REPORT.md, docs/DOCUMENTATION_INDEX.md.
```

## Database

Migrations live in `database/migrations/`. Apply with `pnpm db:migrate`. Schema follows `docs/DATABASE_SPEC.md`.

Seed synthetic users (never real PII): `pnpm db:seed`

## Mobile / Android APK

Build a release APK:

```bash
pnpm apk:build
pnpm apk:publish   # uploads to OCI always-latest URL
```

**Always-latest download (no login):**  
https://quepii.129.225.113.86.nip.io/downloads/quepii.apk

The web `/` and `/auth` pages show a **Download APK** button and QR code pointing at that URL.

CI/CD: `.github/workflows/android-release.yml` builds the APK on push, publishes to OCI, creates a GitHub Release, and publishes a GitHub Packages pointer (`@<owner>/quepii-android`).

Requires GitHub secret `OCI_SSH_KEY` (contents of `.ssh/ssh-key-2026-10-01.key`).

See `docs/ANDROID_RELEASE.md`.

## Web setup

Next.js app at `apps/web` — routes: `/`, `/auth`, `/connect`, `/chat`, `/devices`, `/settings`.

## Security model

Normative documents:

- `docs/SECURITY_MODEL.md`
- `docs/THREAT_MODEL.md`
- `docs/CRYPTOGRAPHY_SPEC.md`
- `docs/DEVICE_MODEL.md`
- `docs/PRIVACY_MODEL.md`
- `docs/DATA_CLASSIFICATION.md`

Tracking: `docs/SECURITY_IMPLEMENTATION_MATRIX.md`, `docs/THREAT_IMPLEMENTATION_MATRIX.md`, `SECURITY.md`.

**Important:** Interim client seal helpers are for pipeline testing. Production messaging requires a reviewed Signal-compatible implementation (see `docs/OPEN_DECISIONS.md`).

## Deployment

See `PRODUCTION_READINESS_REPORT.md` and `docs/DEPLOYMENT.md`. Local compose is not a production topology.

## Status

`docs/IMPLEMENTATION_STATUS.md`
