/**
 * Module 80 — Production data services intent (PostgreSQL / Redis / Object Storage).
 *
 * Current production: Postgres+Redis in docker-compose.oci.yml on private docker net.
 * Managed Autonomous DB / OCI Cache are optional future migrations — not invented here.
 */

variable "compartment_ocid" { type = string }
variable "environment" { type = string }
variable "enable_resources" {
  type    = bool
  default = false
}
variable "media_bucket_name" {
  type    = string
  default = ""
}
variable "backup_bucket_name" {
  type    = string
  default = ""
}

locals {
  media_bucket  = var.media_bucket_name != "" ? var.media_bucket_name : "quepii-${var.environment}-media"
  backup_bucket = var.backup_bucket_name != "" ? var.backup_bucket_name : "quepii-${var.environment}-backups"
}

output "data_services_intent" {
  value = {
    postgresql = {
      mode               = "compose_on_vm_private_network"
      public_access      = "DENY"
      tls                = "prefer managed DB TLS when migrated"
      roles              = ["quepii_app", "quepii_migrate", "quepii_backup", "quepii_admin"]
      app_privileges     = "DML on application tables; no CREATE/DROP by default"
      migrate_privileges = "DDL via migration identity only"
    }
    redis = {
      mode          = "compose_requirepass_private"
      public_access = "DENY"
      auth          = "required"
      persistence   = "AOF optional; ephemeral rebuild acceptable for presence/RL"
      stores        = ["rate_limits", "ws_pubsub", "push_outbox", "presence"]
      never_stores  = ["message_plaintext", "e2ee_private_keys"]
    }
    object_storage = {
      media_bucket     = local.media_bucket
      backup_bucket    = local.backup_bucket
      public_access    = "DENY"
      encryption       = "SSE at rest ≠ application E2EE"
      lifecycle        = "expire abandoned uploads; retain backups per policy"
      enable_resources = var.enable_resources
    }
  }
}

resource "terraform_data" "data_boundary" {
  input = {
    environment = var.environment
    media       = local.media_bucket
    backups     = local.backup_bucket
    enabled     = var.enable_resources
  }
}
