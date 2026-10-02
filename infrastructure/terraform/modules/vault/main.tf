/**
 * Module 79 — OCI Vault secret layout (intent).
 *
 * Does not store secret VALUES. Names only.
 * Application retrieves bundles via instance principal — no static Vault tokens in images.
 */

variable "compartment_ocid" { type = string }
variable "environment" { type = string }
variable "enable_resources" {
  type    = bool
  default = false
}

locals {
  secret_names = [
    "quepii/${var.environment}/database",
    "quepii/${var.environment}/redis",
    "quepii/${var.environment}/auth",
    "quepii/${var.environment}/turn",
    "quepii/${var.environment}/email",
    "quepii/${var.environment}/push",
    "quepii/${var.environment}/object-storage",
    "quepii/${var.environment}/backup-encryption",
  ]
}

output "secret_catalog" {
  value = {
    names            = local.secret_names
    enable_resources = var.enable_resources
    note             = "User E2EE private keys MUST NEVER be stored in OCI Vault."
    rotation         = "Generate → store new version → restart consumers → verify → retire old"
  }
}

resource "terraform_data" "vault_layout" {
  input = {
    environment = var.environment
    secrets     = length(local.secret_names)
    enabled     = var.enable_resources
  }
}
