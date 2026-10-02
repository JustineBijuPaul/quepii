#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="${1:-$ROOT/.ci-artifacts/sbom.cdx.json}"
node "$ROOT/scripts/ci/sbom.mjs" "$OUT"
