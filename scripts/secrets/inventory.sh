#!/usr/bin/env bash
# Module 79 — secret inventory scanner (names/locations only; never prints values).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

echo "## Secret inventory (paths only)"
echo "| Pattern | Hits (files) |"
echo "|---------|--------------|"

patterns=(
  'PASSWORD'
  'SECRET'
  'TOKEN'
  'PRIVATE_KEY'
  'API_KEY'
  'CREDENTIAL'
  'DATABASE_URL'
  'REDIS_URL'
  'TURN_CREDENTIAL'
  'JWT_ACCESS'
  'BACKUP_ENCRYPTION'
)

for p in "${patterns[@]}"; do
  # Exclude node_modules, dist, .git, lockfiles
  count=$(rg -l --glob '!node_modules/**' --glob '!**/dist/**' --glob '!**/.git/**' \
    --glob '!pnpm-lock.yaml' --glob '!**/*.lock' \
    -e "$p" . 2>/dev/null | wc -l | tr -d ' ')
  echo "| \`$p\` | ${count} |"
done

echo
echo "## Fail if committed .env with production-looking secrets"
if git ls-files --error-unmatch .env >/dev/null 2>&1; then
  echo "CRITICAL: .env is tracked by git"
  exit 1
fi
echo "OK: .env not tracked"

echo
echo "## Refuse private key PEM in repo"
if rg -l --glob '!node_modules/**' --glob '!**/.git/**' 'BEGIN (RSA |OPENSSH )?PRIVATE KEY' . 2>/dev/null | head -5 | grep -q .; then
  echo "CRITICAL: private key material found in working tree"
  exit 1
fi
echo "OK: no PEM private keys in tracked search"
