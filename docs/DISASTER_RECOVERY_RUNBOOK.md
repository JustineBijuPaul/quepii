# Quepii — Disaster Recovery Runbook

**Updated:** 2026-10-02 (Modules 81–82)

## Principles

- Backups contain **metadata + ciphertext**, never client private keys or recoverable plaintext of E2EE content.
- Application runtime credentials must **not** be able to delete all backups (dedicated backup identity — Module 78).
- Secrets come from Vault / instance principal (Module 79), never from tribal knowledge or committed `.env`.
- Do not claim physical destruction of all copies (replicas/PITR windows may retain data).
- A backup that has never been restored is not proven recoverable.

## Severity & command

| Severity | Meaning | Commander |
| -------- | ------- | --------- |
| SEV1 | User-facing outage / data risk | On-call + eng lead |
| SEV2 | Degraded (single dependency) | On-call |
| SEV3 | Backup failure without user impact | Ops |

## Incident process

1. **Identify** — health/metrics/alerts (`/ready`, backup lag, IAM audit).  
2. **Classify severity** — table above.  
3. **Incident commander** — single owner for restore point selection.  
4. **Contain** — revoke compromised keys; isolate network if needed.  
5. **Infrastructure recovery** — Terraform / known-good compose.  
6. **Secret recovery** — Vault versions; rotate after compromise.  
7. **Database restore** — isolated verify first when possible.  
8. **Object storage restore** — versioning / replication.  
9. **Application redeploy** — pinned image digests.  
10. **Smoke testing** — checklist below.  
11. **Security validation** — E2EE boundary; no plaintext in logs.  
12. **Traffic restoration** — gradual.  
13. **Monitoring verification** — alerts green.  
14. **Incident closure**.  
15. **Postmortem** — within 72h.

## Backup inventory

| Data | Method | Encryption | Retention |
| ---- | ------ | ---------- | --------- |
| PostgreSQL | `scripts/backup/pg-backup.sh` + OCI automated backups when available | Optional AES (`BACKUP_ENCRYPTION_KEY`) + volume/KMS | ≥ 7 daily; PITR if managed |
| Object storage ciphertext | Bucket versioning / replication | Platform + E2EE | Product retention |
| Redis | Rebuild empty | N/A | None |
| Secrets/config | Vault / Git | KMS / repo | Dual-control / indefinite |
| Infra definitions | Git + Terraform | — | Indefinite |

## Commands (local / staging drill)

```bash
# Backup
pnpm backup:pg
# → .backups/quepii-pg-<UTC>.dump + .sha256 + .manifest.json

# Optional encryption
BACKUP_ENCRYPTION_KEY=... pnpm backup:pg

# Restore into isolated DB and verify
pnpm backup:restore-verify -- .backups/quepii-pg-<UTC>.dump
# → RESTORE_OK + .backups/restore-evidence/restore-<UTC>.json

# Secret path inventory (no values)
pnpm secrets:inventory
```

## Drill evidence

### 2026-10-01 (prior)

| Step | Result |
| ---- | ------ |
| Backup | `quepii-pg-20261001T174018Z.dump` |
| Restore | `RESTORE_OK` elapsed≈1s |

### 2026-10-02 (Modules 81–82)

| Step | Result |
| ---- | ------ |
| Backup | `BACKUP_OK` `pg-20261002T154417Z` size=1783571 |
| SHA-256 | `ffae6c565ae843df46bb46dcad0347e4c52aa011e64de5dd6bb4e101d297498e` |
| Manifest | `verification_status=RESTORE_OK` |
| Restore target | `quepii_restore_drill` (isolated) |
| Integrity | users=1109, messages=137, media=55, orphans=0, core_tables=5 |
| E2EE | ciphertext=bytea; `server_can_decrypt_messages=false` |
| Outcome | **`RESTORE_OK`** `restore-20261002T154451Z` **elapsed_seconds=1** |
| App smoke against restore DB | Deferred |

Measured local Docker Postgres restore ≈ **1 second** for this dataset. Production RTO will be larger.

## RTO / RPO (declared targets)

| Component | RTO (target) | RPO (target) | Notes |
| --------- | ------------ | ------------ | ----- |
| API | 1 hour | n/a | Redeploy containers |
| PostgreSQL | 1–4 hours | ≤ 24h dump / ≤ 15 min PITR | Depends on managed backup |
| Redis | 15 min | Acceptable loss | Rebuild empty |
| Object storage | 1–4 hours | Last successful replication | Versioning |
| Workers | 30 min | Job retry from DB | SKIP LOCKED reclaim |

These are **engineering targets**, not contractual SLAs. Update after production drills.

## Canonical restore order

1. Networking → 2. IAM → 3. Vault/secrets → 4. Database → 5. Redis →  
6. Object storage → 7. Application → 8. Workers → 9. Realtime → 10. TURN →  
11. Monitoring → 12. Verification.

## Recovery scenarios

### A — Database corruption / loss

1. Detect `/ready` 503 / DB alerts.  
2. Select dump or PITR timestamp (prefer last `RESTORE_OK` verified).  
3. Restore to **new** instance / isolated DB first.  
4. Run migrations if needed (`pnpm db:migrate`) with migrate identity.  
5. Point `DATABASE_URL` (from Vault).  
6. Verify FK integrity + smoke auth/login.  
7. Enable traffic.

### B — Object storage loss

1. Restore/replicate bucket.  
2. Verify `media_objects.object_key` existence (sample).  
3. Client download + decrypt (E2EE intact).

### C — Full backend loss

1. Recreate network + compute from Terraform/Git.  
2. Restore secrets from Vault (instance principal).  
3. Restore DB.  
4. Attach object storage.  
5. Deploy API + worker images (known digest).  
6. Migrate + health checks.  
7. E2EE smoke (send ciphertext, partner sync).

### D — Redis failure

1. Restart Redis empty (auth from Vault).  
2. Accept presence/RL loss.  
3. Confirm job reclaim from PostgreSQL.

### E — Credential compromise

1. Disable identity / revoke keys (Module 78).  
2. Rotate Vault secret versions (Module 79).  
3. Rotate DB/Redis/JWT/TURN as needed.  
4. Audit IAM activity.

### F — Bad deployment

1. Roll back to known-good image digest.  
2. Confirm migration compatibility (DB may be forward-only).  
3. Smoke tests before traffic.

### G — Networking misconfiguration

1. Re-apply Terraform network module.  
2. Verify NSG: Internet ↛ PG/Redis.  
3. Restore LB → API path.

## Smoke tests (post-restore)

```text
Health → Auth → Profile → Couple lookup → Message send/receive
→ Media upload/download → Reaction → Realtime → Notification → Calling setup
```

Do not use real sensitive user traffic in isolated drills.

## E2EE checks

- DB backup / restore: ciphertext only.  
- Object backup: encrypted media.  
- No client private keys in backend backup.  
- Logs: no message plaintext.  
- Redis: no plaintext messages.

## Restore failure recovery

| Failure | Operator action |
| ------- | --------------- |
| Corrupted backup | Fall back to prior checksum-valid dump |
| Unavailable backup | Check backup bucket IAM / retention |
| Invalid secret | Restore Vault version; rotate |
| Unavailable DB | Provision new instance; retry restore |
| Broken migration | Stop cutover; use compatible app version |
| Invalid Terraform | Checkout last known-good revision |

## Ransomware / destructive incidents

- Keep backups in separate compartment with immutability / retention lock where OCI supports it.  
- App DB role: no delete-all on backup buckets.  
- Rotate JWT/storage credentials after compromise.

## What DR does **not** recover

- Client device private keys  
- Plaintext messages (never on server)  
- Ephemeral Redis presence/typing  
- Already-expired snaps after GC  
