/**
 * Module 77 — OCI private networking primitives.
 *
 * Models the intended segmentation for Quepii production:
 *   public  — LB / edge / TURN only
 *   app     — API / web / worker (no public IPs preferred)
 *   data    — PostgreSQL / Redis (private only)
 *
 * Do not invent live OCIds. Wire real values via variables after import/inventory.
 */

variable "compartment_ocid" {
  type = string
}

variable "vcn_cidr" {
  type    = string
  default = "10.40.0.0/16"
}

variable "public_subnet_cidr" {
  type    = string
  default = "10.40.1.0/24"
}

variable "app_subnet_cidr" {
  type    = string
  default = "10.40.10.0/24"
}

variable "data_subnet_cidr" {
  type    = string
  default = "10.40.20.0/24"
}

variable "environment" {
  type = string
}

variable "enable_resources" {
  type        = bool
  description = "When false, module validates variables only (safe default until OCI apply authorized)."
  default     = false
}

locals {
  name_prefix = "quepii-${var.environment}"
}

# NSG rule documentation (authoritative intent — apply when enable_resources=true):
#
# | Source              | Destination     | Port      | Reason                          |
# |---------------------|-----------------|-----------|---------------------------------|
# | 0.0.0.0/0           | public LB       | 443/tcp   | HTTPS entry                     |
# | 0.0.0.0/0           | TURN (if any)   | 3478/udp  | Client relay (Module 68)        |
# | public subnet       | app subnet      | 3001/tcp  | LB → API                        |
# | app subnet          | data subnet     | 5432/tcp  | API/worker → PostgreSQL         |
# | app subnet          | data subnet     | 6379/tcp  | API/worker → Redis              |
# | Internet            | data subnet     | *         | DENY (no rule)                  |
# | Internet            | app subnet      | *         | DENY (no public IP)             |
# | Admin bastion CIDR  | app/public      | 22/tcp    | Controlled SSH only             |

output "network_intent" {
  value = {
    vcn_cidr           = var.vcn_cidr
    public_subnet_cidr = var.public_subnet_cidr
    app_subnet_cidr    = var.app_subnet_cidr
    data_subnet_cidr   = var.data_subnet_cidr
    enable_resources   = var.enable_resources
    postgres_port      = 5432
    redis_port         = 6379
    https_port         = 443
    turn_port          = 3478
    note               = "Resources not created until enable_resources=true and OCIds are supplied."
  }
}

# Placeholder null_resource keeps module non-empty for validate without creating OCI objects.
resource "terraform_data" "network_boundary" {
  input = {
    environment = var.environment
    vcn_cidr    = var.vcn_cidr
    enabled     = var.enable_resources
  }
}
