terraform {
  required_version = ">= 1.6.0, < 2.0.0"

  required_providers {
    oci = {
      source  = "oracle/oci"
      version = "~> 6.21"
    }
  }

  # Remote state backend is environment-specific.
  # Configure via -backend-config or environments/*/backend.hcl — never commit credentials.
  # backend "oci" {
  #   bucket    = "quepii-tfstate"
  #   namespace  = "CHANGEME"
  #   key       = "production/terraform.tfstate"
  # }
}
