#!/usr/bin/env bash
# Privacy-safe health watch. Logs a status line. Never prints secrets or message bodies.
set -euo pipefail
API="${QUEPII_HEALTH_URL:-http://127.0.0.1:3001/health}"
WEB="${QUEPII_WEB_URL:-http://127.0.0.1:3000}"
LOG="${QUEPII_HEALTH_LOG:-/var/log/quepii-health.log}"

check() {
  local name="$1" url="$2"
  if curl -sf --max-time 5 "$url" >/dev/null; then
    echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) ok ${name}"
  else
    echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) ALERT ${name}_unavailable" >&2
    echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) ALERT ${name}_unavailable"
  fi
}

{
  check api "$API"
  check web "$WEB"
} >>"$LOG" 2>>"$LOG"
