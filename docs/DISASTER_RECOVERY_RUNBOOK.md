# Quepii — Disaster Recovery Runbook (Module 35)

**Updated:** 2026-10-01

## Principles

- Backups contain **metadata + ciphertext**, never client private keys or recoverable plaintext of E2EE content.
- Application runtime credentials must **not** be able to delete all backups (use separate backup identity).
- Do not claim physical destruction of all copies (replicas/PITR windows may retain data).

## Backup inventory

| Data | Method | Encryption | Retention (recommended) |
| ---- | ------ | ---------- | ----------------------- |
| PostgreSQL | `scripts/backup/pg-backup.sh` (custom format) + OCI automated backups when available | At-rest volume/KMS in prod | ≥ 7 daily; PITR if managed DB |
| Object storage ciphertext | Bucket versioning / replication | Platform + E2EE | Align with product retention; respect snap expiry |
| Redis | Rebuild from empty (ephemeral) | N/A | None required |
| Secrets/config | Vault / sealed backup | KMS | Dual-control |
| Infra definitions | Git | — | Indefinite |

## Commands (local / staging drill)

```bash
# Backup (prefers docker exec into quepii-postgres)
pnpm backup:pg
# → .backups/quepii-pg-<UTC>.dump + .sha256

# Restore into isolated DB and verify
pnpm backup:restore-verify -- .backups/quepii-pg-<UTC>.dump
# → RESTORE_OK db=quepii_restore_drill elapsed_seconds=N
```

## Drill evidence (2026-10-01)

| Step | Result |
| ---- | ------ |
| Backup | `BACKUP_OK` → `.backups/quepii-pg-20261001T174018Z.dump` |
| SHA-256 | `51b602bd8e86249bc59696feb7648844931800928423b56743cffa963f1de549` |
| Restore target | `quepii_restore_drill` (isolated) |
| Integrity | users=567, messages=70, media=29, orphan_messages=0, core tables=5 |
| Outcome | **`RESTORE_OK` `elapsed_seconds=1`** |

Measured restore time on local Docker Postgres ≈ **1 second** for this dataset size. Production RTO will be larger.

## RTO / RPO (declared targets)

| Component | RTO (target) | RPO (target) | Notes |
| --------- | ------------ | ------------ | ----- |
| API | 1 hour | n/a | Redeploy containers |
| PostgreSQL | 1–4 hours | ≤ 15 min (PITR) or last dump | Depends on managed backup |
| Redis | 15 min | Acceptable loss (ephemeral) | Rebuild empty |
| Object storage | 1–4 hours | Last successful replication | Versioning |
| Workers | 30 min | Job retry from DB | SKIP LOCKED reclaim |

These are **engineering targets**, not contractual SLAs. Update after production drills.

## Recovery scenarios

### A — Database loss

1. Detect `/ready` 503 / DB alerts  
2. Select dump or PITR timestamp  
3. Restore to new instance  
4. Run migrations if needed (`pnpm db:migrate`)  
5. Point `DATABASE_URL`  
6. Verify FK integrity + smoke auth/login  
7. Enable traffic  

### B — Object storage loss

1. Restore/replicate bucket  
2. Verify `media_objects.object_key` existence (sample)  
3. Client download + decrypt  

### C — Full backend loss

1. Recreate network + compute from IaC/Git  
2. Restore secrets from Vault  
3. Restore DB  
4. Attach object storage  
5. Deploy API + worker images (known digest)  
6. Migrate + health checks  
7. E2EE smoke (send ciphertext, partner sync)  

## Incident process

1. **Detect** — health/metrics/alerts  
2. **Severity** — SEV1 user-facing outage vs SEV2 degraded  
3. **Authority** — on-call + eng lead for restore point selection  
4. **Communicate** — status without revealing private content  
5. **Restore** — this runbook  
6. **Verify** — `/ready`, security smoke, orphan checks  
7. **Postmortem** — within 72h  

## Ransomware / destructive incidents

- Keep backups in separate tenancy/compartment with immutability / retention lock where OCI supports it  
- App DB role: no `DROP` on backup buckets  
- Rotate JWT/storage credentials after compromise  

## What DR does **not** recover

- Client device private keys  
- Plaintext messages (never on server)  
- Ephemeral Redis presence/typing  
- Already-expired snaps after GC  
