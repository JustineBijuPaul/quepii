# Quepii — Testing Strategy (Module 31)

**Updated:** 2026-10-01

## Pyramid

```text
                 E2E (browser/mobile) — PARTIAL / limited env
              /       \
        Integration   Security regression
          /               \
       API / DB / WS / Storage
             |
           Unit (crypto, config, shared, sync cursor, job policy)
```

## Inventory

| Class | Location | Status |
| ----- | -------- | ------ |
| Unit | `packages/crypto`, `config`, `shared`; `apps/api/src/**/*.test.ts`; `apps/worker/src/job-policy.test.ts` | NEEDS_PERFECTION |
| Integration | `apps/api/tests/integration/*` | NEEDS_PERFECTION |
| Security | `apps/api/tests/security/*` (incl. modules 16–35) | NEEDS_PERFECTION |
| E2EE | crypto unit + devices-e2ee + sentinel boundary tests | NEEDS_PERFECTION |
| WebSocket | modules-21-25 security | NEEDS_PERFECTION |
| Jobs | worker unit + snap/deletion paths in security | NEEDS_PERFECTION |
| Backup/restore | `scripts/backup/*` + restore drill | NEEDS_PERFECTION |
| Web E2E | — | PARTIAL (API journey via security/integration; no Playwright suite yet) |
| Mobile E2E | — | BLOCKED / limitation (no Detox/Maestro in CI; `apps/mobile` test script is noop) |
| Load | `scripts/perf/baseline.mjs` | PARTIAL (health/ready/metrics baseline) |

## Commands

```bash
pnpm test:unit
pnpm test:integration
pnpm test:security
pnpm --filter @quepii/worker test
pnpm typecheck
pnpm backup:pg
pnpm backup:restore-verify -- .backups/<dump>
pnpm perf:baseline
```

## Plaintext boundary

Sentinel: `QUEPII_TEST_PRIVATE_SENTINEL_31_35_12345`

Test encrypts with `sealPayload` then asserts absence from API responses, Redis push outbox, metrics, and DB escape/hex encodings of ciphertext.

Also: `QUEPII_PRIVATE_BOUNDARY_26_30_SENTINEL_12345` / `QUEPII_STORAGE_PRIVATE_SENTINEL_26_30`.

## Quality gates (CI)

See `.github/workflows/ci.yml`:

1. Secret scan (gitleaks)
2. Frozen lockfile install
3. Dependency audit (high+; advisory until fully triaged)
4. Package build + typecheck
5. Unit tests (crypto, shared, config, api, worker)
6. Migrate + API up
7. Integration + security suites
8. API container build + non-root / no `.env` in image

## Flaky tests

Prefer deterministic waits (health poll loops) over arbitrary long sleeps. WS tests use bounded auth timeouts. Rate limits raised in `.env.test` for suites.

## Coverage philosophy

Prefer security-critical branch coverage over global percentage. Critical uncovered areas remaining: full Double Ratchet (Gate 1), browser E2E, mobile E2E, multi-instance WS load.
