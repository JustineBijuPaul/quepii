#!/usr/bin/env bash
# Deploy Quepii API + Web to the dedicated Always Free OCI VM.
#
# Usage:
#   scripts/deploy-oci.sh
#
# Env:
#   OCI_HOST            default 129.225.113.86
#   OCI_USER            default ubuntu
#   OCI_SSH_KEY_FILE    default ~/.ssh/quepii_oci_rsa or .ssh/ssh-key-2026-10-01.key
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOST="${OCI_HOST:-129.225.113.86}"
USER_NAME="${OCI_USER:-ubuntu}"
PUBLIC_HOST="quepii.${HOST}.nip.io"
REMOTE_DIR="/home/${USER_NAME}/quepii"

if [[ -f "${HOME}/.ssh/quepii_oci_rsa" ]]; then
  KEY="${OCI_SSH_KEY_FILE:-${HOME}/.ssh/quepii_oci_rsa}"
elif [[ -f "${ROOT}/.ssh/ssh-key-2026-10-01.key" ]]; then
  KEY="${OCI_SSH_KEY_FILE:-${ROOT}/.ssh/ssh-key-2026-10-01.key}"
else
  KEY="${OCI_SSH_KEY_FILE:-}"
fi
if [[ -z "$KEY" || ! -f "$KEY" ]]; then
  echo "SSH key not found. Set OCI_SSH_KEY_FILE." >&2
  exit 1
fi
chmod 600 "$KEY" || true

SSH=(ssh -i "$KEY" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new "$USER_NAME@$HOST")
SCP=(scp -i "$KEY" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new)
RSYNC=(rsync -az --delete -e "ssh -i $KEY -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new")

echo "==> 1/7 Provision host (swap, docker, caddy)"
"${SSH[@]}" 'set -e
  if ! swapon --show | grep -q .; then
    if [[ ! -f /swapfile ]]; then
      sudo fallocate -l 2G /swapfile || sudo dd if=/dev/zero of=/swapfile bs=1M count=2048
      sudo chmod 600 /swapfile
      sudo mkswap /swapfile
    fi
    sudo swapon /swapfile || true
    grep -q "/swapfile" /etc/fstab || echo "/swapfile none swap sw 0 0" | sudo tee -a /etc/fstab
  fi
  if ! command -v docker >/dev/null; then
    curl -fsSL https://get.docker.com | sudo sh
    sudo usermod -aG docker '"$USER_NAME"'
  fi
  if ! command -v caddy >/dev/null; then
    sudo apt-get update -y
    sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
    curl -1sLf "https://dl.cloudsmith.io/public/caddy/stable/gpg.key" | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf "https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt" | sudo tee /etc/apt/sources.list.d/caddy-stable.list
    sudo apt-get update -y
    sudo apt-get install -y caddy
  fi
  sudo mkdir -p /var/www/quepii/downloads
  sudo chown -R caddy:caddy /var/www/quepii
  free -h | head -2
  docker --version
  caddy version
'

echo "==> 2/7 Build images locally"
cd "$ROOT"
docker build -f infrastructure/docker/api.Dockerfile -t quepii-api:oci .
docker build -f infrastructure/docker/web.Dockerfile \
  --build-arg NEXT_PUBLIC_API_URL="https://${PUBLIC_HOST}/api" \
  --build-arg NEXT_PUBLIC_APK_DOWNLOAD_URL="https://${PUBLIC_HOST}/downloads/quepii.apk" \
  -t quepii-web:oci .

echo "==> 3/7 Transfer images to ${HOST} (scp + docker load)"
IMG_DIR="${TMPDIR:-/tmp}/quepii-oci-images"
mkdir -p "$IMG_DIR"
docker save quepii-api:oci | gzip -1 > "${IMG_DIR}/quepii-api.tgz"
docker save quepii-web:oci | gzip -1 > "${IMG_DIR}/quepii-web.tgz"
SCP_KEEP=(scp -i "$KEY" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o ServerAliveCountMax=120)
SSH_KEEP=(ssh -i "$KEY" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o ServerAliveCountMax=120 "$USER_NAME@$HOST")
"${SCP_KEEP[@]}" "${IMG_DIR}/quepii-api.tgz" "${IMG_DIR}/quepii-web.tgz" "${USER_NAME}@${HOST}:~/"
"${SSH_KEEP[@]}" 'set -e
  DOCKER=docker
  if ! docker info >/dev/null 2>&1; then DOCKER="sudo docker"; fi
  $DOCKER load < ~/quepii-api.tgz
  $DOCKER load < ~/quepii-web.tgz
  rm -f ~/quepii-api.tgz ~/quepii-web.tgz
  $DOCKER images | grep quepii || true
'

echo "==> 4/7 Sync compose + generate .env if missing"
"${SSH[@]}" "mkdir -p ${REMOTE_DIR}"
"${RSYNC[@]}" \
  "$ROOT/docker-compose.oci.yml" \
  "$ROOT/infrastructure/caddy/quepii.Caddyfile" \
  "${USER_NAME}@${HOST}:${REMOTE_DIR}/"

"${SSH[@]}" "set -e
  cd ${REMOTE_DIR}
  if [[ ! -f .env ]]; then
    PG_PASS=\$(openssl rand -base64 24 | tr -d '/+=' | head -c 32)
    REDIS_PASS=\$(openssl rand -base64 24 | tr -d '/+=' | head -c 32)
    JWT=\$(openssl rand -base64 48 | tr -d '\\n')
    ADMIN_PASS=\$(openssl rand -base64 24 | tr -d '/+=' | head -c 24)Xx1!
    cat > .env <<EOF
POSTGRES_USER=quepii
POSTGRES_PASSWORD=\${PG_PASS}
REDIS_PASSWORD=\${REDIS_PASS}
JWT_ACCESS_SECRET=\${JWT}
APP_URL=https://${PUBLIC_HOST}
API_URL=https://${PUBLIC_HOST}/api
API_PUBLIC_URL=https://${PUBLIC_HOST}/api
CORS_ORIGINS=https://${PUBLIC_HOST}
ADMIN_BOOTSTRAP_EMAIL=admin@quepii.local
ADMIN_BOOTSTRAP_PASSWORD=\${ADMIN_PASS}
EOF
    chmod 600 .env
    echo \"Created ${REMOTE_DIR}/.env (secrets on server only)\"
    echo \"ADMIN_BOOTSTRAP_EMAIL=admin@quepii.local\"
    echo \"ADMIN_BOOTSTRAP_PASSWORD=\${ADMIN_PASS}\"
  else
    echo \"Reusing existing ${REMOTE_DIR}/.env\"
  fi
"

echo "==> 5/7 Open host firewall 80/443 + migrate + start stack"
"${SSH[@]}" "set -e
  # OCI Ubuntu default iptables REJECT all except SSH — open HTTP/S for Caddy/ACME.
  sudo iptables -C INPUT -p tcp --dport 80 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT -p tcp --dport 80 -j ACCEPT
  sudo iptables -C INPUT -p tcp --dport 443 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT -p tcp --dport 443 -j ACCEPT
  if command -v netfilter-persistent >/dev/null; then sudo netfilter-persistent save || true; fi

  cd ${REMOTE_DIR}
  DOCKER=docker
  if ! docker info >/dev/null 2>&1; then DOCKER='sudo docker'; fi
  \$DOCKER compose -f docker-compose.oci.yml --env-file .env up -d postgres redis
  for i in \$(seq 1 40); do
    \$DOCKER compose -f docker-compose.oci.yml --env-file .env ps | grep -q healthy && break
    sleep 2
  done
  # Migrate before API boots (admin bootstrap requires admin_accounts).
  PG_PASS=\$(grep ^POSTGRES_PASSWORD= .env | cut -d= -f2-)
  \$DOCKER compose -f docker-compose.oci.yml --env-file .env run --rm --no-deps \
    -e DATABASE_URL=postgresql://quepii:\${PG_PASS}@postgres:5432/quepii \
    api node apps/api/dist/infrastructure/migrate.js
  \$DOCKER compose -f docker-compose.oci.yml --env-file .env up -d
  for i in \$(seq 1 50); do
    if curl -sf http://127.0.0.1:3001/health >/dev/null; then break; fi
    sleep 3
  done
  curl -sf http://127.0.0.1:3001/health
"

echo "==> 6/7 Configure Caddy"
"${SSH[@]}" "set -e
  HOST_IP=${HOST}
  sudo sed \"s/HOST_IP/\${HOST_IP}/g\" ${REMOTE_DIR}/quepii.Caddyfile | sudo tee /etc/caddy/Caddyfile >/dev/null
  sudo caddy validate --config /etc/caddy/Caddyfile
  sudo systemctl enable caddy
  sudo systemctl restart caddy
  sleep 2
  sudo systemctl is-active caddy
"

echo "==> 7/7 Smoke checks"
sleep 5
set +e
echo "-- local health via SSH --"
"${SSH[@]}" 'curl -sf http://127.0.0.1:3001/health && curl -sf http://127.0.0.1:3001/ready && curl -sf http://127.0.0.1:3000 >/dev/null && echo WEB_OK'
echo "-- public HTTPS --"
curl -sI --max-time 30 "https://${PUBLIC_HOST}/" | head -15
curl -sf --max-time 30 "https://${PUBLIC_HOST}/api/health" && echo
curl -sf --max-time 30 "https://${PUBLIC_HOST}/api/ready" && echo
API_URL="https://${PUBLIC_HOST}/api" node "$ROOT/scripts/smoke/production-smoke.mjs"
set -e

echo ""
echo "DEPLOY_OK https://${PUBLIC_HOST}"
echo "API      https://${PUBLIC_HOST}/api/health"
echo "Admin bootstrap credentials are printed above only when .env was first created — store securely."
