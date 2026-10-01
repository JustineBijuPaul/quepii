# Quepii

Privacy-first, end-to-end encrypted, two-person communication for Android, iOS, and Web.

A Quepii account can have **exactly one active connected partner**. Clients encrypt private content; the backend authenticates, authorizes, routes, and stores ciphertext and minimal metadata.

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
PostgreSQL Redis   Object storage (encrypted blobs)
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
```

## Database

Migrations live in `database/migrations/`. Apply with `pnpm db:migrate`. Schema follows `docs/DATABASE_SPEC.md`.

Seed synthetic users (never real PII): `pnpm db:seed`

## Mobile setup

`apps/mobile` contains secure-storage contracts and screen requirements. Full Expo/RN native toolchain integration is the next mobile milestone (Keystore/Keychain, biometrics, WebRTC, push).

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
