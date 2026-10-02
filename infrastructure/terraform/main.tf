/**
 * Quepii OCI Terraform foundation (Modules 76–77).
 *
 * Current production topology (from docs/OCI_DEPLOY.md + docker-compose.oci.yml):
 *   Single Always Free VM + host Caddy + compose (API/web loopback, PG/Redis private docker net).
 *
 * This root module:
 *   1. Documents and validates the target private-network architecture.
 *   2. Does NOT create fake VCN/LB/DB resources by default (enable_resources=false).
 *   3. Is ready for import of the existing compute instance once OCIds are supplied.
 *
 * Apply against production only after inventory + plan review.
 */

variable "enable_network_resources" {
  type        = bool
  description = "Create OCI VCN/subnet/NSG resources. Keep false until inventory/import is complete."
  default     = false
}

variable "enable_iam_resources" {
  type    = bool
  default = false
}

variable "enable_vault_resources" {
  type    = bool
  default = false
}

variable "enable_data_resources" {
  type    = bool
  default = false
}

module "network" {
  source = "./modules/network"

  compartment_ocid = var.compartment_ocid
  environment      = var.environment
  enable_resources = var.enable_network_resources
}

module "iam" {
  source = "./modules/iam"

  compartment_ocid = var.compartment_ocid
  tenancy_ocid     = var.tenancy_ocid
  environment      = var.environment
  enable_resources = var.enable_iam_resources
}

module "vault" {
  source = "./modules/vault"

  compartment_ocid = var.compartment_ocid
  environment      = var.environment
  enable_resources = var.enable_vault_resources
}

module "data_services" {
  source = "./modules/data_services"

  compartment_ocid = var.compartment_ocid
  environment      = var.environment
  enable_resources = var.enable_data_resources
}

output "architecture" {
  value = {
    mode = "single_vm_compose_edge"
    public = [
      "HTTPS :443 (host Caddy / future LB)",
      "SSH :22 (restricted admin CIDR — ops)",
      "TURN :3478 (optional, Module 68)",
    ]
    private_docker = [
      "postgres:5432 (quepii_net only — not published on OCI compose)",
      "redis:6379 (quepii_net + requirepass)",
    ]
    loopback_only = [
      "api 127.0.0.1:3001",
      "web 127.0.0.1:3000",
    ]
    network_module = module.network.network_intent
    iam            = module.iam.identity_inventory
    vault          = module.vault.secret_catalog
    data_services  = module.data_services.data_services_intent
  }
}

output "apply_guidance" {
  value = <<-EOT
    1. Export OCI credentials (or use ~/.oci/config).
    2. Fill compartment_ocid / tenancy_ocid via tfvars (gitignored).
    3. terraform init && terraform validate && terraform plan
    4. Import existing instance/VCN before enable_network_resources=true.
    5. Never commit terraform.tfstate or *.tfvars with secrets.
  EOT
}
