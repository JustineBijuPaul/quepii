#!/usr/bin/env bash
# Publish Quepii APK to OCI Caddy downloads (always-latest URL).
#
# Usage:
#   scripts/publish-apk-to-oci.sh [path-to-apk]
#
# Env:
#   OCI_HOST            default 129.225.113.86 (dedicated quepii Always Free VM)
#   OCI_USER            default ubuntu
#   OCI_SSH_KEY_FILE    path to private key (default .ssh/ssh-key-2026-10-01.key)
#   OCI_SSH_KEY         optional PEM contents; written to a temp key file when set
#   OCI_APK_REMOTE_PATH default /var/www/quepii/downloads/quepii.apk
#   PUBLIC_DOWNLOAD_HOST default quepii.<OCI_HOST>.nip.io
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOST="${OCI_HOST:-129.225.113.86}"
USER_NAME="${OCI_USER:-ubuntu}"
KEY="${OCI_SSH_KEY_FILE:-$ROOT/.ssh/ssh-key-2026-10-01.key}"
REMOTE_PATH="${OCI_APK_REMOTE_PATH:-/var/www/quepii/downloads/quepii.apk}"
PUBLIC_HOST="${PUBLIC_DOWNLOAD_HOST:-quepii.${HOST}.nip.io}"
APK="${1:-$ROOT/dist/apk/quepii.apk}"
TMP_KEY=""

cleanup() {
  if [[ -n "${TMP_KEY}" && -f "${TMP_KEY}" ]]; then
    rm -f "${TMP_KEY}"
  fi
}
trap cleanup EXIT

# If OCI_SSH_KEY holds PEM material (not a path), materialize a temp key file.
if [[ -n "${OCI_SSH_KEY:-}" ]]; then
  if [[ -f "${OCI_SSH_KEY}" ]]; then
    KEY="${OCI_SSH_KEY}"
  elif [[ "${OCI_SSH_KEY}" == *"BEGIN"* && "${OCI_SSH_KEY}" == *"PRIVATE KEY"* ]]; then
    TMP_KEY="$(mktemp)"
    # Preserve exact PEM bytes; ensure trailing newline for OpenSSH parsers.
    printf '%s' "${OCI_SSH_KEY}" > "${TMP_KEY}"
    [[ "$(tail -c1 "${TMP_KEY}" | wc -l)" -eq 0 ]] && printf '\n' >> "${TMP_KEY}"
    KEY="${TMP_KEY}"
  fi
fi

if [[ ! -f "$KEY" ]]; then
  echo "SSH key not found: $KEY" >&2
  echo "Set OCI_SSH_KEY_FILE to a key path, or OCI_SSH_KEY to PEM contents." >&2
  exit 1
fi
# Shared/NTFS mounts often force 0777; OpenSSH rejects that — copy to a strict temp key.
if [[ "$(stat -c '%a' "$KEY" 2>/dev/null || echo 777)" != "600" ]]; then
  TMP_KEY="$(mktemp)"
  cp "$KEY" "$TMP_KEY"
  chmod 600 "$TMP_KEY"
  KEY="$TMP_KEY"
fi
# Fail fast with a clear error if the secret PEM is corrupted.
if ! ssh-keygen -y -f "$KEY" >/dev/null 2>&1; then
  echo "SSH key is unreadable/corrupt (check OCI_SSH_KEY secret formatting)." >&2
  exit 1
fi

if [[ ! -f "$APK" ]]; then
  echo "APK not found: $APK — run scripts/build-android-apk.sh first" >&2
  exit 1
fi

SIZE="$(wc -c < "$APK" | tr -d ' ')"
if [[ "$SIZE" -lt 1000000 ]]; then
  echo "Refusing to publish suspiciously small file ($SIZE bytes)" >&2
  exit 1
fi

SSH=(ssh -i "$KEY" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new "$USER_NAME@$HOST")
SCP=(scp -i "$KEY" -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new)

STAGING="quepii.apk.upload"
echo "==> Uploading ${SIZE} bytes → ${USER_NAME}@${HOST}:${REMOTE_PATH}"
# Stage in home (not /tmp): some hosts purge /tmp between scp and the follow-up ssh.
"${SCP[@]}" "$APK" "${USER_NAME}@${HOST}:~/${STAGING}"

# Ensure Caddy site + downloads dir exist (idempotent)
"${SSH[@]}" "set -e
  test -f \"\$HOME/${STAGING}\"
  sudo mkdir -p /var/www/quepii/downloads
  sudo mv \"\$HOME/${STAGING}\" \"$REMOTE_PATH\"
  sudo chown -R caddy:caddy /var/www/quepii
  sudo chmod 644 \"$REMOTE_PATH\"
  ls -lh \"$REMOTE_PATH\"
"

# Sync edge Caddyfile (APK path must not be gzip-encoded). Dedicated VM → replace whole file.
CADDY_SRC="$ROOT/infrastructure/caddy/quepii.Caddyfile"
if [[ -f "$CADDY_SRC" ]]; then
  TMP_CADDY="$(mktemp)"
  sed "s/HOST_IP/${HOST}/g" "$CADDY_SRC" > "$TMP_CADDY"
  "${SCP[@]}" "$TMP_CADDY" "${USER_NAME}@${HOST}:~/quepii.Caddyfile"
  rm -f "$TMP_CADDY"
  "${SSH[@]}" "set -e
    sudo mv \$HOME/quepii.Caddyfile /etc/caddy/Caddyfile
    sudo chown root:root /etc/caddy/Caddyfile
    sudo chmod 644 /etc/caddy/Caddyfile
    sudo caddy validate --config /etc/caddy/Caddyfile
    sudo systemctl reload caddy || sudo systemctl restart caddy
  "
fi

echo "==> Published: https://${PUBLIC_HOST}/downloads/quepii.apk"
"${SSH[@]}" "curl -sI --max-time 20 https://${PUBLIC_HOST}/downloads/quepii.apk | head -15" || true
