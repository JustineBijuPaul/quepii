#!/usr/bin/env bash
# Module 81 — PostgreSQL backup with integrity manifest.
# Contains metadata + ciphertext only — never client E2EE private keys.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT_DIR="${BACKUP_DIR:-$ROOT/.backups}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_ID="pg-${STAMP}"
mkdir -p "$OUT_DIR"
FILE="$OUT_DIR/quepii-${BACKUP_ID}.dump"
MANIFEST="$OUT_DIR/quepii-${BACKUP_ID}.manifest.json"
CONTAINER="${POSTGRES_CONTAINER:-quepii-postgres}"
DB_USER="${POSTGRES_USER:-quepii}"
DB_NAME="${POSTGRES_DB:-quepii}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"

cleanup_on_fail() {
  echo "BACKUP_FAILED id=${BACKUP_ID}" >&2
  rm -f "$FILE" "$FILE.sha256" "$FILE.enc" "$MANIFEST" 2>/dev/null || true
  exit 1
}
trap cleanup_on_fail ERR

echo "Backing up to $FILE (container=$CONTAINER)"
if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx "$CONTAINER"; then
  docker exec "$CONTAINER" pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc --no-owner --no-acl >"$FILE"
else
  if [[ -z "${DATABASE_URL:-}" ]]; then
    echo "BACKUP_FAILED: DATABASE_URL required when container unavailable" >&2
    exit 1
  fi
  # Never print DATABASE_URL
  pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" --file="$FILE"
fi

if [[ ! -s "$FILE" ]]; then
  echo "BACKUP_FAILED: empty dump" >&2
  exit 1
fi

SIZE="$(wc -c <"$FILE" | tr -d ' ')"
sha256sum "$FILE" | tee "$FILE.sha256" >/dev/null
HASH="$(cut -d' ' -f1 "$FILE.sha256")"

ENCRYPTED=false
FINAL_FILE="$FILE"
if [[ -n "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  ENC_FILE="${FILE}.enc"
  # AES-256-CBC via openssl; key from env/Vault — never logged
  openssl enc -aes-256-cbc -salt -pbkdf2 \
    -in "$FILE" -out "$ENC_FILE" \
    -pass env:BACKUP_ENCRYPTION_KEY
  rm -f "$FILE"
  FINAL_FILE="$ENC_FILE"
  sha256sum "$ENC_FILE" | tee "$ENC_FILE.sha256" >/dev/null
  HASH="$(cut -d' ' -f1 "$ENC_FILE.sha256")"
  SIZE="$(wc -c <"$ENC_FILE" | tr -d ' ')"
  ENCRYPTED=true
fi

RETENTION_UNTIL="$(date -u -d "+${RETENTION_DAYS} days" +%Y-%m-%dT%H:%M:%SZ 2>/dev/null \
  || date -u -v+"${RETENTION_DAYS}"d +%Y-%m-%dT%H:%M:%SZ 2>/dev/null \
  || echo "")"

cat >"$MANIFEST" <<EOF
{
  "backup_id": "${BACKUP_ID}",
  "created_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "source": "postgresql",
  "type": "full_custom_format",
  "file": "$(basename "$FINAL_FILE")",
  "size_bytes": ${SIZE},
  "checksum_sha256": "${HASH}",
  "encryption": ${ENCRYPTED},
  "retention_until": "${RETENTION_UNTIL}",
  "verification_status": "pending",
  "contains_plaintext_messages": false,
  "contains_client_private_keys": false
}
EOF

# Prune dumps older than retention (manifests/sha accompany)
find "$OUT_DIR" -name 'quepii-pg-*.dump*' -mtime "+${RETENTION_DAYS}" -delete 2>/dev/null || true
find "$OUT_DIR" -name 'quepii-pg-*.manifest.json' -mtime "+${RETENTION_DAYS}" -delete 2>/dev/null || true

trap - ERR
echo "BACKUP_OK id=${BACKUP_ID} file=${FINAL_FILE} size=${SIZE} encrypted=${ENCRYPTED}"
echo "MANIFEST ${MANIFEST}"
