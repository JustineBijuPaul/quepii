/**
 * Module 78 — OCI IAM least-privilege intent.
 *
 * Default enable_resources=false: validates structure without creating tenancy policies
 * until compartment OCIds and dynamic-group matching rules are supplied from inventory.
 */

variable "compartment_ocid" { type = string }
variable "tenancy_ocid" { type = string }
variable "environment" { type = string }
variable "enable_resources" {
  type    = bool
  default = false
}
variable "api_instance_ocids" {
  type        = list(string)
  default     = []
  description = "Compute instance OCIDs for API/worker dynamic group matching"
}

locals {
  prefix = "quepii-${var.environment}"
  identities = {
    terraform = {
      purpose     = "Infrastructure provisioning"
      permissions = "Manage network/compute/vault/objectstorage in compartment only"
      not         = "Tenancy-wide admin; user private keys"
    }
    api_runtime = {
      purpose     = "API process via instance principal"
      permissions = "Read secrets quepii/${var.environment}/*; use object-storage media bucket"
      not         = "IAM manage; backup delete; vault admin; compute destroy"
    }
    worker = {
      purpose     = "Background jobs"
      permissions = "Read required secrets; object-storage media lifecycle; DB via app DSN"
      not         = "IAM; backups; network"
    }
    backup = {
      purpose     = "Backup upload/verify"
      permissions = "Write/read backup bucket only; DB dump credentials via vault backup secret"
      not         = "Application JWT/TURN secrets; IAM; production media delete-all"
    }
    operator = {
      purpose     = "Named human admins (MFA)"
      permissions = "Break-glass read + limited manage in compartment"
      not         = "Shared root-like accounts"
    }
  }
}

output "identity_inventory" {
  value = local.identities
}

output "policy_intent" {
  value = {
    api_read_secrets        = "allow dynamic-group ${local.prefix}-api to read secret-bundles in compartment where target.name matches 'quepii/${var.environment}/*'"
    api_use_objects         = "allow dynamic-group ${local.prefix}-api to manage objects in compartment where target.bucket.name='quepii-${var.environment}-media'"
    api_deny_iam            = "API must NOT manage users/groups/policies"
    backup_objects          = "allow dynamic-group ${local.prefix}-backup to manage objects in compartment where target.bucket.name='quepii-${var.environment}-backups'"
    backup_deny_app_secrets = "backup identity must NOT read JWT/TURN secret bundles"
  }
}

resource "terraform_data" "iam_boundary" {
  input = {
    environment      = var.environment
    enable_resources = var.enable_resources
    api_instances    = length(var.api_instance_ocids)
  }
}

# When enable_resources=true and OCIds are real, operators add:
#   oci_identity_dynamic_group.api
#   oci_identity_policy.api_runtime
# Matching rules MUST be reviewed — never grant manage all-resources to runtime.
