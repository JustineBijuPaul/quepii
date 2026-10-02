# Module 76 — OCI Terraform Foundation

## Status

| Area | Status |
|------|--------|
| Terraform layout + pinned OCI provider | **IMPLEMENTED** |
| `terraform init -backend=false` | **TESTED LOCALLY** |
| `terraform validate` | **TESTED LOCALLY** |
| `terraform fmt -check` | **TESTED LOCALLY** |
| Remote state backend | **PARTIAL** (stubbed; not configured) |
| Import of live Always Free VM | **NOT VERIFIED** (needs real OCIds) |
| `terraform apply` production | **NOT VERIFIED** (intentionally not run) |

## Layout

```text
infrastructure/terraform/
  versions.tf
  providers.tf
  main.tf
  modules/network/
  terraform.tfvars.example
  .gitignore
  README.md
  .terraform.lock.hcl
```

Default `enable_network_resources = false` — documents intent without inventing undeployed VCN/LB/DB resources that diverge from the live compose-on-VM topology.

## Secrets

No passwords/TURN/JWT in `.tf`. Credentials via env / `~/.oci/config` / tfvars (gitignored).

## Evidence

- `infrastructure/terraform/*`
- Local: Terraform v1.9.8, `oracle/oci` ~> 6.21 (resolved 6.37.0)
