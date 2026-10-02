# Provider credentials MUST come from environment / OCI CLI config / instance principal.
# Never commit tenancy OCID, user OCID, private keys, or auth tokens.

variable "tenancy_ocid" {
  type        = string
  description = "OCI tenancy OCID"
  default     = ""
}

variable "user_ocid" {
  type        = string
  description = "OCI user OCID (API key auth). Empty when using instance principal."
  default     = ""
}

variable "fingerprint" {
  type        = string
  description = "API key fingerprint"
  default     = ""
}

variable "private_key_path" {
  type        = string
  description = "Path to PEM private key (not committed)"
  default     = ""
}

variable "region" {
  type        = string
  description = "OCI region"
  default     = "eu-frankfurt-1"
}

variable "compartment_ocid" {
  type        = string
  description = "Target compartment OCID"
  default     = ""
}

variable "environment" {
  type        = string
  description = "Environment name (dev|staging|production)"
  default     = "production"
  validation {
    condition     = contains(["dev", "staging", "production"], var.environment)
    error_message = "environment must be dev, staging, or production"
  }
}

provider "oci" {
  tenancy_ocid     = var.tenancy_ocid != "" ? var.tenancy_ocid : null
  user_ocid        = var.user_ocid != "" ? var.user_ocid : null
  fingerprint      = var.fingerprint != "" ? var.fingerprint : null
  private_key_path = var.private_key_path != "" ? var.private_key_path : null
  region           = var.region
}
