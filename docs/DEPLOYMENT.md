# Deployment

## Local

Docker Compose provides PostgreSQL, Redis, MinIO. API/web run on the host via pnpm.

## Production requirements

- TLS 1.2+ (prefer 1.3)
- Private PostgreSQL / Redis networks
- Private object storage buckets
- Secrets manager for JWT and storage credentials
- Horizontal API with sticky or shared Redis for WS fan-out
- Workers for retention/deletion
- TURN with short-lived credentials
- Monitoring, alerting, encrypted backups + restore drills

Container build: `infrastructure/docker/api.Dockerfile`

## OCI (dedicated Always Free VM)

Target: `quepii` @ `129.225.113.86` → https://quepii.129.225.113.86.nip.io

```bash
pnpm deploy:oci
```

See `docs/OCI_DEPLOY.md` for security-list ports, reboot recovery, and smoke checks.

See `PRODUCTION_READINESS_REPORT.md` / `docs/FINAL_AUDIT_REPORT.md` before go-live.
