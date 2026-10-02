#!/usr/bin/env bash
# Module 81/82 — restore into isolated DB, verify, write restore evidence.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# Accept optional leading "--" from pnpm script args.
DUMP_IN="${1:-}"
if [[ "$DUMP_IN" == "--" ]]; then
  DUMP_IN="${2:-}"
fi
if [[ -z "$DUMP_IN" || ! -f "$DUMP_IN" ]]; then
  echo "Usage: $0 <dump-file[.enc]>" >&2
  exit 2
fi
CONTAINER="${POSTGRES_CONTAINER:-quepii-postgres}"
DB_USER="${POSTGRES_USER:-quepii}"
TARGET_DB="${RESTORE_TARGET_DB:-quepii_restore_drill}"
EVIDENCE_DIR="${RESTORE_EVIDENCE_DIR:-$ROOT/.backups/restore-evidence}"
RESTORE_ID="restore-$(date -u +%Y%m%dT%H%M%SZ)"
START_TS=$(date +%s)
mkdir -p "$EVIDENCE_DIR"

DUMP="$DUMP_IN"
TMP_DEC=""
cleanup() {
  if [[ -n "${TMP_DEC:-}" && -f "$TMP_DEC" ]]; then
    rm -f "$TMP_DEC"
  fi
  return 0
}
trap cleanup EXIT

if [[ "$DUMP_IN" == *.enc ]]; then
  if [[ -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
    echo "RESTORE_FAIL: BACKUP_ENCRYPTION_KEY required for .enc dumps" >&2
    exit 1
  fi
  TMP_DEC="$(mktemp)"
  openssl enc -d -aes-256-cbc -pbkdf2 \
    -in "$DUMP_IN" -out "$TMP_DEC" \
    -pass env:BACKUP_ENCRYPTION_KEY
  DUMP="$TMP_DEC"
fi

# Verify companion checksum when present
if [[ -f "${DUMP_IN}.sha256" ]]; then
  (cd "$(dirname "$DUMP_IN")" && sha256sum -c "$(basename "$DUMP_IN").sha256") || {
    echo "RESTORE_FAIL: checksum mismatch" >&2
    exit 1
  }
fi

echo "Dropping/creating $TARGET_DB in $CONTAINER"
docker exec -i "$CONTAINER" psql -U "$DB_USER" -d postgres -v ON_ERROR_STOP=1 <<SQL
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${TARGET_DB}' AND pid <> pg_backend_pid();
DROP DATABASE IF EXISTS ${TARGET_DB};
CREATE DATABASE ${TARGET_DB} OWNER ${DB_USER};
SQL

echo "Restoring $DUMP_IN → $TARGET_DB"
docker exec -i "$CONTAINER" pg_restore -U "$DB_USER" -d "$TARGET_DB" --no-owner --no-acl <"$DUMP"

echo "Verifying integrity"
USERS=$(docker exec "$CONTAINER" psql -U "$DB_USER" -d "$TARGET_DB" -tAc "SELECT COUNT(*) FROM users;")
MESSAGES=$(docker exec "$CONTAINER" psql -U "$DB_USER" -d "$TARGET_DB" -tAc "SELECT COUNT(*) FROM messages;")
MEDIA=$(docker exec "$CONTAINER" psql -U "$DB_USER" -d "$TARGET_DB" -tAc "SELECT COUNT(*) FROM media_objects;")
ORPHANS=$(docker exec "$CONTAINER" psql -U "$DB_USER" -d "$TARGET_DB" -tAc \
  "SELECT COUNT(*) FROM messages m LEFT JOIN conversations c ON c.id = m.conversation_id WHERE c.id IS NULL;")
TABLES=$(docker exec "$CONTAINER" psql -U "$DB_USER" -d "$TARGET_DB" -tAc \
  "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('users','messages','media_objects','devices','sessions');")

# Ciphertext column exists and is BYTEA — server cannot decrypt E2EE payloads from restore alone.
CT_TYPE=$(docker exec "$CONTAINER" psql -U "$DB_USER" -d "$TARGET_DB" -tAc \
  "SELECT data_type FROM information_schema.columns WHERE table_name='messages' AND column_name='ciphertext';")

USERS=$(echo "$USERS" | tr -d '[:space:]')
MESSAGES=$(echo "$MESSAGES" | tr -d '[:space:]')
MEDIA=$(echo "$MEDIA" | tr -d '[:space:]')
ORPHANS=$(echo "$ORPHANS" | tr -d '[:space:]')
TABLES=$(echo "$TABLES" | tr -d '[:space:]')
CT_TYPE=$(echo "$CT_TYPE" | tr -d '[:space:]')

RESULT="RESTORE_OK"
if [[ "$ORPHANS" != "0" ]]; then RESULT="RESTORE_FAIL"; fi
if [[ "$TABLES" != "5" ]]; then RESULT="RESTORE_FAIL"; fi
if [[ "$CT_TYPE" != "bytea" ]]; then RESULT="RESTORE_FAIL"; fi

END_TS=$(date +%s)
ELAPSED=$((END_TS - START_TS))

EVIDENCE_FILE="$EVIDENCE_DIR/${RESTORE_ID}.json"
cat >"$EVIDENCE_FILE" <<EOF
{
  "restore_id": "${RESTORE_ID}",
  "started_at": "$(date -u -d "@${START_TS}" +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || date -u +%Y-%m-%dT%H:%M:%SZ)",
  "completed_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "source_backup": "$(basename "$DUMP_IN")",
  "target_environment": "isolated_docker",
  "target_db": "${TARGET_DB}",
  "database_validation": {
    "users": ${USERS:-0},
    "messages": ${MESSAGES:-0},
    "media": ${MEDIA:-0},
    "orphan_messages": ${ORPHANS:-0},
    "core_tables": ${TABLES:-0},
    "messages_ciphertext_type": "${CT_TYPE}"
  },
  "object_validation": "not_applicable_local_drill",
  "application_validation": "not_started_against_restore_db",
  "e2ee_boundary": {
    "server_can_decrypt_messages": false,
    "ciphertext_column_present": $([[ "$CT_TYPE" == "bytea" ]] && echo true || echo false),
    "client_private_keys_in_backup": false
  },
  "smoke_tests": "deferred_to_operator_when_app_pointed_at_restore",
  "elapsed_seconds": ${ELAPSED},
  "result": "${RESULT}"
}
EOF

# Update companion manifest verification_status if present
MANIFEST="${DUMP_IN%.enc}"
MANIFEST="${MANIFEST%.dump}.manifest.json"
# For quepii-pg-TIMESTAMP.dump → quepii-pg-TIMESTAMP.manifest.json
BASE_NO_EXT="${DUMP_IN%.enc}"
BASE_NO_EXT="${BASE_NO_EXT%.dump}"
if [[ -f "${BASE_NO_EXT}.manifest.json" ]]; then
  python3 - <<PY
import json
p="${BASE_NO_EXT}.manifest.json"
with open(p) as f: m=json.load(f)
m["verification_status"]="${RESULT}"
with open(p,"w") as f: json.dump(m,f,indent=2)
PY
fi

echo "EVIDENCE ${EVIDENCE_FILE}"
if [[ "$RESULT" != "RESTORE_OK" ]]; then
  echo "$RESULT orphan_messages=$ORPHANS tables=$TABLES ciphertext_type=$CT_TYPE" >&2
  exit 1
fi
echo "RESTORE_OK db=$TARGET_DB elapsed_seconds=$ELAPSED restore_id=$RESTORE_ID"
