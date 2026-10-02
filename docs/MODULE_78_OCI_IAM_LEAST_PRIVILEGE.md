# Module 78 — OCI IAM & Least Privilege

**Evidence classes used below:** CODE IMPLEMENTED · LOCAL TESTED · TERRAFORM VALIDATED · OCI RESOURCE CREATED · OCI CONFIGURATION VERIFIED · PRODUCTION VERIFIED · NOT VERIFIED · BLOCKED

## Status

| Capability | Status |
| ---------- | ------ |
| Identity inventory (documented) | CODE IMPLEMENTED |
| Terraform IAM module (intent + outputs) | CODE IMPLEMENTED · TERRAFORM VALIDATED (structure; `enable_resources=false`) |
| Dynamic groups / live policies | NOT VERIFIED · BLOCKED (no compartment/instance OCIDs applied) |
| Authorization probe (ALLOW/DENY matrix) | NOT VERIFIED on OCI |
| Runtime without admin credentials | CODE IMPLEMENTED (intent); PRODUCTION VERIFIED = NO |

## Architecture (target)

```text
Instance / Resource
        │
        ▼
Dynamic Group  (quepii-<env>-api | -worker | -backup)
        │
        ▼
IAM Policy (compartment-scoped)
        │
        ▼
OCI Resource (Vault secret / media bucket / backup bucket)
```

Human operators use **named** accounts + MFA. Terraform uses a dedicated provisioning identity scoped to the environment compartment. Application containers must **not** embed OCI user API keys.

## Identity inventory

| Identity | Purpose | Resource | Permissions | Environment |
| -------- | ------- | -------- | ----------- | ----------- |
| Terraform | Infrastructure | OCI compartment | Network/compute/vault/objectstorage manage in compartment | Production (when applied) |
| API runtime | API process | Vault + media objects | Read `quepii/<env>/*` secrets; manage objects in media bucket only | Production |
| Worker | Background jobs | Vault + media | Subset of API (jobs/media lifecycle); no IAM | Production |
| Backup | Backup ops | Backup bucket (+ dump creds) | Read/write backup bucket; **not** JWT/TURN secret bundles | Production |
| Operator | Human break-glass | Compartment | Explicit limited manage; MFA | Production |
| CI/CD | Build/deploy | Images/registry | Push images / deploy; no tenancy admin | CI |

Source of truth for intent: `infrastructure/terraform/modules/iam/` (`identity_inventory` + `policy_intent` outputs).

## Explicit denials (runtime)

API / Worker MUST NOT:

* manage users, groups, or policies;
* destroy compute / VCN;
* delete all backups;
* administer Vault (create/delete vaults or rotate master keys);
* use tenancy-wide administrator credentials.

## Policy minimization checklist

For every policy statement document:

1. Resource  
2. Action  
3. Identity  
4. Reason  
5. Narrowing opportunity  

Broad `manage all-resources` for runtime is **forbidden** unless written exception + review.

## Incident containment

| Action | Procedure |
| ------ | --------- |
| Disable compromised identity | Remove from dynamic group / disable user; revoke API keys |
| Rotate credentials | Rotate Vault secret versions + DB/Redis passwords (Module 79) |
| Revoke API keys | OCI Console / CLI on user; never reuse compromised PEM |
| Disable dynamic-group access | Empty matching rule or delete group membership |
| Replace compromised instance | Terminate instance; new instance joins DG by tag/OCID rule |
| Audit IAM activity | OCI Audit logs for policy/user/key events |

## Tests

| Test | Result |
| ---- | ------ |
| Terraform module validates with `enable_resources=false` | TERRAFORM VALIDATED (prior session) |
| Live `API → read required secret` ALLOW | NOT VERIFIED |
| Live `API → unrelated secret` DENY | NOT VERIFIED |
| Live `API → IAM modify` DENY | NOT VERIFIED |
| Live `Backup → app JWT secret` DENY | NOT VERIFIED |

## Definition of done vs reality

| DoD item | Reality |
| -------- | ------- |
| Workload identities separated | Documented + TF intent; **not** created in tenancy |
| Runtime without admin credentials | Compose still uses env secrets today |
| Least-privilege policies | Intent only until OCIds + apply |
| MFA for humans | Operator process; **NOT VERIFIED** in tenancy |
| Authorization tested | **NOT VERIFIED** |

## Blockers

1. Real compartment OCId + instance OCIDs for dynamic-group matching.  
2. Terraform apply with `enable_resources=true` after review.  
3. OCI authorization probes from actual workloads.
