# Quepii — OCI deploy (dedicated Always Free VM)

**Target instance:** `quepii` · Public IP `129.225.113.86` · Shape `VM.Standard.E2.1.Micro`  
**Public URL:** https://quepii.129.225.113.86.nip.io  
**Last reviewed:** 2026-10-01

## What gets deployed

Lean stack for 1 GB RAM (+ 2 GB swap):

| Service | Bind | Notes |
| ------- | ---- | ----- |
| Postgres 16 | internal docker net | `shared_buffers=64MB` |
| Redis 7 | internal | `maxmemory 64mb` + password |
| API | `127.0.0.1:3001` | `MEDIA_STORAGE=local` |
| Web (Next) | `127.0.0.1:3000` | baked `NEXT_PUBLIC_API_URL=…/api` |
| Caddy | `:80`/`:443` | TLS via Let's Encrypt for nip.io |

Compose file: `docker-compose.oci.yml`  
Deploy script: `scripts/deploy-oci.sh`

## Prerequisites (OCI console)

1. Instance **Running** (reboot if SSH hangs after a failed transfer).  
2. **Ingress** on the VCN security list / NSG for the subnet:
   - TCP **22** (admin SSH)
   - TCP **80** (HTTP ACME + redirect)
   - TCP **443** (HTTPS)
3. SSH key matching `.ssh/ssh-key-2026-10-01.key` / `~/.ssh/quepii_oci_rsa`.  
4. Host iptables: Ubuntu OCI images often **REJECT** all non-SSH traffic. `deploy-oci.sh` opens 80/443 and persists via `netfilter-persistent`.

## Deploy from laptop

```bash
# Optional override
export OCI_HOST=129.225.113.86
export OCI_SSH_KEY_FILE=~/.ssh/quepii_oci_rsa

./scripts/deploy-oci.sh
```

The script:

1. Adds 2G swap, installs Docker + Caddy  
2. Builds `quepii-api:oci` + `quepii-web:oci` locally  
3. `scp` + `docker load` on the VM  
4. Creates `/home/ubuntu/quepii/.env` (first run only) with strong secrets + admin bootstrap  
5. `docker compose -f docker-compose.oci.yml up -d` + migrations  
6. Installs Caddyfile reverse-proxy (`/api` → API, `/` → web, `/downloads` → APK dir)  
7. Runs smoke checks  

Admin password is printed **once** when `.env` is first created. Store it securely; it is not committed.

## APK publish (same host)

```bash
pnpm apk:build
OCI_HOST=129.225.113.86 pnpm apk:publish
```

Defaults in `scripts/publish-apk-to-oci.sh` now point at `129.225.113.86`.

## Smoke

```bash
API_URL=https://quepii.129.225.113.86.nip.io/api pnpm smoke
API_URL=https://quepii.129.225.113.86.nip.io/api pnpm smoke:full
```

## Ops notes

* 1 GB RAM is tight — prefer not running MinIO/coturn/worker on this VM.  
* If SSH dies mid-transfer, **reboot the instance** in OCI console, then re-run `./scripts/deploy-oci.sh` (images load is idempotent; `.env` is reused).  
* Secrets live only in `/home/ubuntu/quepii/.env` on the server.
