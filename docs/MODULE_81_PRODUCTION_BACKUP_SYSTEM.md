# Module 81 — Production Backup System

## Status

| Capability | Status |
| ---------- | ------ |
| Automated `pg_dump` + SHA-256 + manifest | CODE IMPLEMENTED · LOCAL TESTED |
| Optional AES-256-CBC encryption (`BACKUP_ENCRYPTION_KEY`) | CODE IMPLEMENTED |
| Isolated restore verify + evidence JSON | CODE IMPLEMENTED · LOCAL TESTED |
| Retention policy (default 7 days in manifest) | CODE IMPLEMENTED |
| OCI backup bucket + dedicated IAM | CODE IMPLEMENTED (TF intent) · NOT VERIFIED live |
| Automated alerts (missed/failed backup) | PARTIAL (script fails loud; OCI alarms NOT VERIFIED) |
| Production backup to OCI Object Storage | NOT VERIFIED |

## Scope

| Data | Method | Notes |
| ---- | ------ | ----- |
| PostgreSQL | `pnpm backup:pg` → custom-format dump | Metadata + ciphertext only |
| Object storage | Bucket versioning / replication (ops) | Not dump-scripted here |
| Config | Git + Terraform | No secret values |
| Redis | Not backed up | Rebuild ephemeral |
| Secrets | Vault versions | Never plaintext in dump archives |

## Strategy

* **Full** logical dump (custom format) on schedule (operator/cron).  
* Optional envelope encryption before leaving host.  
* Manifest fields: `backup_id`, `created_at`, `source`, `type`, `size_bytes`, `checksum_sha256`, `encryption`, `retention_until`, `verification_status`.  
* Upload to separate backup bucket with backup identity (when OCI wired).

## Frequency & retention (declared)

| Cadence | Retention | Notes |
| ------- | --------- | ----- |
| Frequent / daily dump | ≥ 7 days (`BACKUP_RETENTION_DAYS`) | Default in script |
| Weekly / monthly | Operator policy on Object Storage lifecycle | NOT VERIFIED in OCI |

## RPO (backup-facing)

| Component | Target RPO |
| --------- | ---------- |
| PostgreSQL | ≤ 24h with daily dumps; ≤ 15 min if managed PITR enabled later |
| Object storage | Last successful replication / version |
| Redis | Acceptable loss (rebuild) |
| Config | Git HEAD |

## Encryption & access

* Optional `BACKUP_ENCRYPTION_KEY` from Vault (never logged).  
* Key must not live beside unencrypted dumps in the same uncontrolled share.  
* API runtime must not hold backup-bucket delete-all rights (Module 78).

## Verification

Do not trust job exit alone:

1. Non-empty dump  
2. SHA-256 companion  
3. Manifest written  
4. `pnpm backup:restore-verify` → `RESTORE_OK` + evidence JSON  

## Local drill evidence (2026-10-02)

| Step | Result |
| ---- | ------ |
| Backup | `BACKUP_OK` `pg-20261002T154417Z` size=1783571 encrypted=false |
| Checksum | `ffae6c565ae843df46bb46dcad0347e4c52aa011e64de5dd6bb4e101d297498e` |
| Restore | `RESTORE_OK` `restore-20261002T154451Z` elapsed_seconds=1 |
| Integrity | users=1109, messages=137, media=55, orphan_messages=0, core_tables=5, ciphertext=bytea |

## Failure modes

Script reports `BACKUP_FAILED` and removes incomplete artifacts on error. Operators must alert on absence of fresh manifests / `RESTORE_OK` lag — OCI alarm wiring **NOT VERIFIED**.
