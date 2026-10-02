#!/usr/bin/env bash
# Module 84 — lightweight SAST (no SaaS dependency). Fail on high-confidence patterns.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
FAIL=0
TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT

# Dangerous eval / Function in application packages
if rg -n --glob '!**/node_modules/**' --glob '!**/*.test.ts' --glob '!**/*.md' \
  -e '\beval\s*\(' -e 'new Function\s*\(' \
  apps packages >"$TMP" 2>/dev/null && [[ -s "$TMP" ]]; then
  echo "SAST_FAIL: eval/Function usage"
  cat "$TMP"
  FAIL=1
fi

# Hardcoded private key PEM in source/infra
if rg -n --glob '!**/node_modules/**' --glob '!**/*.md' \
  'BEGIN (RSA |OPENSSH |EC )?PRIVATE KEY' apps packages infrastructure >"$TMP" 2>/dev/null && [[ -s "$TMP" ]]; then
  echo "SAST_FAIL: private key material"
  cat "$TMP"
  FAIL=1
fi

if [[ "$FAIL" -ne 0 ]]; then
  exit 1
fi
echo "SAST_OK"
