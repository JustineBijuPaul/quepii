#!/usr/bin/env bash
# Module 79 — inject OCI Vault secrets into process environment before app start.
# Prefer instance principal. Never echo secret values.
set -euo pipefail

MODE="${SECRETS_PROVIDER:-env}"
ENV_NAME="${SECRETS_ENVIRONMENT:-production}"
REQUIRED="${SECRETS_REQUIRED_BUNDLES:-database,redis,auth}"

if [[ "$MODE" != "oci-vault" ]]; then
  exec "$@"
fi

if ! command -v oci >/dev/null 2>&1; then
  echo "SECRETS_ERROR: oci CLI required when SECRETS_PROVIDER=oci-vault" >&2
  exit 1
fi

IFS=',' read -r -a BUNDLES <<<"$REQUIRED"
for b in "${BUNDLES[@]}"; do
  b="$(echo "$b" | xargs)"
  [[ -z "$b" ]] && continue
  NAME="quepii/${ENV_NAME}/${b}"
  echo "SECRETS_FETCH bundle=${NAME}"
  CONTENT_B64="$(oci secrets secret-bundle get-secret-bundle-by-name \
    --secret-name "$NAME" \
    --auth instance_principal \
    --raw-output \
    --query 'data."secret-bundle-content".content' 2>/dev/null || true)"
  if [[ -z "${CONTENT_B64}" ]]; then
    echo "SECRETS_ERROR: failed to fetch ${NAME}" >&2
    exit 1
  fi
  # Decode JSON object of KEY=VALUE pairs into env (no print).
  while IFS= read -r line; do
    export "$line"
  done < <(CONTENT_B64="$CONTENT_B64" python3 - <<'PY'
import base64, json, os, re
raw = base64.b64decode(os.environ["CONTENT_B64"]).decode("utf-8")
data = json.loads(raw)
forbid = re.compile(r"private_key|identity_key|recovery_secret|media_key", re.I)
for k, v in data.items():
    if not isinstance(v, str) or not v:
        continue
    if forbid.search(k):
        raise SystemExit(f"forbidden secret key: {k}")
    if not re.match(r"^[A-Z][A-Z0-9_]*$", k):
        raise SystemExit(f"invalid env key: {k}")
    # Print KEY=value for bash export; caller must not log this stream.
    print(f"{k}={v}")
PY
)
done

echo "SECRETS_OK mode=oci-vault bundles=${REQUIRED}"
exec "$@"
