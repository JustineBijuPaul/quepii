#!/usr/bin/env bash
# Module 84 — Terraform / compose security heuristics.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
FAIL=0

scan_file() {
  local f="$1"
  [[ -f "$f" ]] || return 0
  if rg -n '0\.0\.0\.0/0' "$f" | rg -i 'ingress|cidr|ssh|22|5432|6379' >/dev/null 2>&1; then
    # Allow documented deny-lists in comments/docs modules — check terraform only for open admin
    if [[ "$f" == *.tf ]] && rg -n '0\.0\.0\.0/0' "$f" | rg -v '^\s*#' | rg -i 'ssh|22' >/dev/null 2>&1; then
      echo "IAC_FAIL: unrestricted SSH in $f"
      FAIL=1
    fi
  fi
  if rg -n -i 'password\s*=\s*"[^"$\{][^"]+"' "$f" >/dev/null 2>&1; then
    echo "IAC_FAIL: hardcoded password-like assignment in $f"
    FAIL=1
  fi
}

while IFS= read -r -d '' f; do
  scan_file "$f"
done < <(find infrastructure -type f \( -name '*.tf' -o -name '*.yml' -o -name '*.yaml' \) -print0 2>/dev/null)

# Public DB/Redis publish in prod example is a smell if present without comment
if [[ -f docker-compose.prod.example.yml ]]; then
  if rg -n '5432:5432|6379:6379' docker-compose.prod.example.yml >/dev/null 2>&1; then
    echo "IAC_FAIL: prod example publishes DB/Redis ports"
    FAIL=1
  fi
fi

if [[ "$FAIL" -ne 0 ]]; then
  exit 1
fi
echo "IAC_SCAN_OK"
