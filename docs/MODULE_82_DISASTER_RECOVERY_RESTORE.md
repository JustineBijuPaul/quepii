# Module 82 — Disaster Recovery & Restore

## Status

| Capability | Status |
| ---------- | ------ |
| Disaster scenarios documented | CODE IMPLEMENTED (this doc + runbook) |
| RPO / RTO declared | CODE IMPLEMENTED |
| Isolated DB restore drill | LOCAL TESTED (`RESTORE_OK`, ~1s) |
| Full infra rebuild from Terraform in OCI | NOT VERIFIED |
| Application smoke after restore | PARTIAL (DB integrity only; app not pointed at restore DB) |
| E2EE boundary after restore | LOCAL TESTED (ciphertext bytea; no client keys in backup) |
| Production DR | NOT VERIFIED |

## Disaster scenarios

| ID | Scenario | Recovery outline |
| -- | -------- | ---------------- |
| A | DB corruption | Restore dump/PITR to new DB; cutover DSN |
| B | DB deletion | Recreate instance; restore latest verified backup |
| C | App host failure | Redeploy known-good image; secrets via Vault |
| D | Redis failure | Restart empty Redis; reclaim jobs from DB |
| E | Object storage failure | Restore/replicate bucket; verify media keys |
| F | Networking misconfig | Re-apply Terraform network; NSG review |
| G | Credential compromise | Contain IAM; rotate Vault secrets; revoke keys |
| H | Bad deployment | Rollback image digest; migration compatibility check |
| I | Region/service outage | Documented as future; **no** active-active claim |

## RTO / RPO targets

| Component | RTO (target) | RPO (target) |
| --------- | ------------ | ------------ |
| API / workers | ≤ 1 hour | n/a |
| PostgreSQL | 1–4 hours | ≤ 24h dump; ≤ 15 min if PITR |
| Redis | ≤ 15 min | Acceptable loss |
| Object storage | 1–4 hours | Last replication |
| Config / Terraform | ≤ 2 hours | Git |

**Measured local restore (DB only):** ~1 second for ~1.8 MB dump (2026-10-02). This is **not** production RTO.

## Restore order (canonical)

1. OCI networking  
2. IAM / dynamic groups  
3. Vault / secrets  
4. Database restore  
5. Redis (empty or rebuilt)  
6. Object storage attach/restore  
7. Application  
8. Workers  
9. Realtime  
10. TURN  
11. Monitoring  
12. Verification / smoke  

## E2EE recovery validation

After backend restore:

* `messages.ciphertext` remains bytea ciphertext  
* Server still cannot decrypt  
* Client private keys are **not** in backup  
* Clients re-establish sessions per Modules 69–71  

Local evidence: `e2ee_boundary.server_can_decrypt_messages=false` in restore JSON.

## Restore evidence schema

```text
restore_id, started_at, completed_at, source_backup,
target_environment, database_validation, object_validation,
application_validation, smoke_tests, elapsed_seconds, result
```

Never record secrets or message plaintext.

## Rollback

* Known-good container digest  
* Known-good Terraform revision  
* Migration forward-only awareness (DB rollback ≠ app rollback)  
* Compatible Vault secret versions  

## Definition of done vs reality

| DoD | Reality |
| --- | ------- |
| RPO/RTO defined | Yes (targets) |
| Production restore tested | **No** — local Docker only |
| Infra recovery reproducible | Terraform present; OCI apply **NOT VERIFIED** |
| Smoke tests post-restore | Deferred |
| Runbook | Updated `docs/DISASTER_RECOVERY_RUNBOOK.md` |
