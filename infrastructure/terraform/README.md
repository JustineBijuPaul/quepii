# Quepii OCI Terraform (Modules 76–77)

## Purpose

Reproducible foundation for OCI networking and compute **without inventing undeployed resources**.

Default `enable_network_resources = false` so `terraform plan` documents intent without creating a parallel VCN that does not match the live Always Free VM + Compose topology.

## Commands

```bash
cd infrastructure/terraform
cp terraform.tfvars.example terraform.tfvars   # fill OCIds locally
terraform fmt -check
terraform init -backend=false                 # until remote state chosen
terraform validate
# terraform plan   # requires valid OCI credentials + OCIds
```

## Drift

- Authoritative app deploy today: `scripts/deploy-oci.sh` + `docker-compose.oci.yml`
- Terraform becomes authoritative for VCN/NSG once resources are imported and `enable_network_resources=true`
- Detect drift: `terraform plan` + OCI console comparison

## Secrets

Never put DB passwords, TURN secrets, or JWT keys in `.tf` files. Inject via OCI Vault / instance env (Module 79).
