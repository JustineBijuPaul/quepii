#!/usr/bin/env bash
# Logical PostgreSQL backup for Quepii (ciphertext + metadata — never client private keys).
# Prefer docker exec against the same Postgres major version as the server.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT_DIR="${BACKUP_DIR:-$ROOT/.backups}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$OUT_DIR"
FILE="$OUT_DIR/quepii-pg-$STAMP.dump"
CONTAINER="${POSTGRES_CONTAINER:-quepii-postgres}"
DB_USER="${POSTGRES_USER:-quepii}"
DB_NAME="${POSTGRES_DB:-quepii}"

echo "Backing up to $FILE (container=$CONTAINER)"
if docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  docker exec "$CONTAINER" pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc --no-owner --no-acl >"$FILE"
else
  DATABASE_URL="${DATABASE_URL:-postgresql://quepii:quepii@127.0.0.1:5434/quepii}"
  pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" --file="$FILE"
fi
sha256sum "$FILE" | tee "$FILE.sha256"
echo "BACKUP_OK $FILE"
