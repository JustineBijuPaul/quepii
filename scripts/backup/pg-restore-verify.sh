#!/usr/bin/env bash
# Restore into an isolated database and verify schema + FK sanity.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DUMP="${1:-}"
if [[ -z "$DUMP" || ! -f "$DUMP" ]]; then
  echo "Usage: $0 <dump-file>" >&2
  exit 2
fi
CONTAINER="${POSTGRES_CONTAINER:-quepii-postgres}"
DB_USER="${POSTGRES_USER:-quepii}"
TARGET_DB="${RESTORE_TARGET_DB:-quepii_restore_drill}"
START_TS=$(date +%s)

echo "Dropping/creating $TARGET_DB in $CONTAINER"
docker exec -i "$CONTAINER" psql -U "$DB_USER" -d postgres -v ON_ERROR_STOP=1 <<SQL
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${TARGET_DB}' AND pid <> pg_backend_pid();
DROP DATABASE IF EXISTS ${TARGET_DB};
CREATE DATABASE ${TARGET_DB} OWNER ${DB_USER};
SQL

echo "Restoring $DUMP → $TARGET_DB"
# Stream dump into container pg_restore (same major version)
docker exec -i "$CONTAINER" pg_restore -U "$DB_USER" -d "$TARGET_DB" --no-owner --no-acl <"$DUMP"

echo "Verifying integrity"
docker exec -i "$CONTAINER" psql -U "$DB_USER" -d "$TARGET_DB" -v ON_ERROR_STOP=1 <<'SQL'
SELECT COUNT(*) AS users FROM users;
SELECT COUNT(*) AS messages FROM messages;
SELECT COUNT(*) AS media FROM media_objects;
SELECT COUNT(*) AS orphan_messages
FROM messages m
LEFT JOIN conversations c ON c.id = m.conversation_id
WHERE c.id IS NULL;
SQL

ORPHANS=$(docker exec "$CONTAINER" psql -U "$DB_USER" -d "$TARGET_DB" -tAc \
  "SELECT COUNT(*) FROM messages m LEFT JOIN conversations c ON c.id = m.conversation_id WHERE c.id IS NULL;")
if [[ "$(echo "$ORPHANS" | tr -d '[:space:]')" != "0" ]]; then
  echo "RESTORE_FAIL orphan messages=$ORPHANS" >&2
  exit 1
fi

# Ciphertext is an opaque BYTEA — clients may upload any bytes. Recovery verifies
# structural integrity, not cryptographic validity of historical test fixtures.
TABLES=$(docker exec "$CONTAINER" psql -U "$DB_USER" -d "$TARGET_DB" -tAc \
  "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('users','messages','media_objects','devices','sessions');")
if [[ "$(echo "$TABLES" | tr -d '[:space:]')" != "5" ]]; then
  echo "RESTORE_FAIL missing core tables count=$TABLES" >&2
  exit 1
fi

END_TS=$(date +%s)
ELAPSED=$((END_TS - START_TS))
echo "RESTORE_OK db=$TARGET_DB elapsed_seconds=$ELAPSED"
