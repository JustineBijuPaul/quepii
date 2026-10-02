# Module 79 — Production Secret Management / Vault

## Status

| Capability | Status |
| ---------- | ------ |
| Secret inventory script | CODE IMPLEMENTED · LOCAL TESTED |
| `SECRETS_PROVIDER=env\|oci-vault` abstraction | CODE IMPLEMENTED · LOCAL TESTED |
| Entrypoint Vault injection (instance principal) | CODE IMPLEMENTED |
| Terraform Vault name catalog | CODE IMPLEMENTED · TERRAFORM VALIDATED (intent) |
| Secrets in OCI Vault | NOT VERIFIED · BLOCKED |
| Runtime fetch from production workload | NOT VERIFIED |
| Static Vault token in image | Absent (by design) |

## Secret classification

### Application secrets

* `JWT_ACCESS_SECRET` (and related session signing)
* TURN shared credential material (`TURN_CREDENTIAL`)

### Infrastructure secrets

* `DATABASE_URL` / DB role passwords  
* `REDIS_URL`  
* Object-storage credentials  
* Email / push provider credentials  
* `BACKUP_ENCRYPTION_KEY`

### User cryptographic material (NEVER in Vault)

* Client identity / signed-prekey private keys  
* Double-ratchet / session private state  
* Media content keys held on client  
* Recovery secrets owned by the user

## Naming (environment-aware)

```text
quepii/<environment>/database
quepii/<environment>/redis
quepii/<environment>/auth
quepii/<environment>/turn
quepii/<environment>/email
quepii/<environment>/push
quepii/<environment>/object-storage
quepii/<environment>/backup-encryption
```

Terraform catalog: `infrastructure/terraform/modules/vault/`.

## Runtime retrieval

Preferred production path:

```text
entrypoint-with-secrets.sh
  → SECRETS_PROVIDER=oci-vault
  → oci CLI + instance_principal
  → decode bundle JSON → export env keys
  → exec API/worker
  → never log values
```

Fallback/helper: `apps/api/src/infrastructure/secrets.ts` (`fetchOciSecretBundle`, `loadProductionSecrets`, fail-closed).

Local/dev remains `SECRETS_PROVIDER=env` (compose `.env`).

## Caching / exposure rules

* Load once at process start (entrypoint or startup).  
* Do not re-fetch per HTTP request.  
* Do not persist secrets to disk.  
* Health/debug endpoints must not echo secrets (`redactSecretKey`).

## Rotation

| Secret | Procedure |
| ------ | --------- |
| DB password | New Vault version → `ALTER ROLE` → rolling restart → verify `/ready` → retire old |
| Redis password | New version → update Redis `requirepass` → restart consumers → verify |
| JWT | Prefer overlapping validity / dual secret window if implemented; else controlled session invalidation |
| TURN | Update Vault + coturn shared secret together (Module 68); short-lived client creds unaffected after rollout |
| Email/Push | Provider console + Vault version + worker restart |

## Failure behavior

Missing required bundle with `oci-vault` → **exit non-zero** (`SECRETS_ERROR`).  
No silent fallback to `default-secret` / empty string in production mode.

## Tests

| Test | Result |
| ---- | ------ |
| `secrets.test.ts` (4 cases) | LOCAL TESTED · pass |
| `pnpm secrets:inventory` | LOCAL TESTED · `.env` not tracked; no PEM private keys in search |
| Live Vault fetch via instance principal | NOT VERIFIED |
| JWT/DB rotation drill in OCI | NOT VERIFIED |

## Inventory snapshot (paths only)

Pattern hit counts from `scripts/secrets/inventory.sh` (repo scan, not values): PASSWORD/SECRET/TOKEN/DATABASE_URL/REDIS_URL etc. present in docs/examples/config — expected. Committed production `.env` = **absent**.
