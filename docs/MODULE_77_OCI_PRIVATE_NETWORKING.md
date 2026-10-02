# Module 77 — OCI Private Networking

## Status

| Area | Status |
|------|--------|
| Network intent in Terraform module | **IMPLEMENTED** (disabled create-by-default) |
| Live VCN/private subnet apply | **NOT VERIFIED** |
| Compose OCI: PG/Redis not published | **IMPLEMENTED** (static review of `docker-compose.oci.yml`) |
| API/web loopback bind on OCI | **IMPLEMENTED** (compose) |
| Internet → PG/Redis deny (live probe) | **NOT VERIFIED** from this agent host |
| TURN controlled public exception | **DOCUMENTED** (Module 68) |

## Target segmentation

```text
Internet → HTTPS :443 (Caddy/LB) → app (loopback/private)
                                  → data (postgres/redis docker net / future private subnet)
Optional: TURN public UDP/TCP 3478 with ephemeral creds only
```

## Current production model (honest)

Single Always Free VM + Docker Compose + host Caddy. Isolation today is **host firewall + docker network + loopback binds**, not multi-tier OCI private subnets.

Terraform `modules/network` encodes the NSG allowlist intent for when `enable_network_resources=true` after import.

## Connectivity matrix (intent)

| Path | Expected |
|------|----------|
| Internet → HTTPS | ALLOW |
| Internet → PostgreSQL | DENY |
| Internet → Redis | DENY |
| Internet → API :3001 | DENY (loopback only) |
| App → PostgreSQL | ALLOW |
| App → Redis | ALLOW |
| Client → TURN | ALLOW (if deployed) |

## Evidence

- `docker-compose.oci.yml` (no host publish for PG/Redis)
- `infrastructure/terraform/modules/network/main.tf`
- `docs/OCI_DEPLOY.md`, `docs/OCI_INFRASTRUCTURE.md`
