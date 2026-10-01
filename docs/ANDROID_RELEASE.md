# Android APK build & release

## Always-latest download URL

```text
https://quepii.129.159.236.124.nip.io/downloads/quepii.apk
```

Shown (with QR) on `/` and `/auth` without login.

## Local build

```bash
pnpm install
pnpm --filter @quepii/types build
pnpm --filter @quepii/crypto build
pnpm --filter @quepii/api-client build
pnpm apk:build
```

Outputs:

- `dist/apk/quepii.apk` (stable name)
- `dist/apk/quepii-<version>-<timestamp>.apk`
- `apps/web/public/downloads/quepii.apk` (local web)

## Publish to OCI

Requires `.ssh/ssh-key-2026-10-01.key` (gitignored). On filesystems that force world-writable modes (e.g. some shared mounts), copy the key to `~/.ssh/quepii_oci_rsa` with mode `600` and set `OCI_SSH_KEY_FILE` to that path.

```bash
pnpm apk:publish
# or
pnpm apk:release
```

Creates `/var/www/quepii/downloads/quepii.apk` and ensures the Caddy site
`quepii.<ip>.nip.io` serves `/downloads/*`.

## CI/CD

Workflow: `.github/workflows/android-release.yml`

On push to `main` (mobile/packages/scripts changes) or manual dispatch:

1. Build release APK
2. Upload GitHub Actions artifact
3. SCP to OCI (overwrites always-latest)
4. Create GitHub Release with APK assets
5. Publish `@<owner>/quepii-android` pointer package to GitHub Packages

### Required GitHub secret

| Secret | Value |
|--------|-------|
| `OCI_SSH_KEY` | Full private key PEM from `.ssh/ssh-key-2026-10-01.key` (script accepts PEM contents or a file path via `OCI_SSH_KEY_FILE`) |

```bash
gh secret set OCI_SSH_KEY < .ssh/ssh-key-2026-10-01.key
```

`GITHUB_TOKEN` (automatic) is used for Releases + Packages (`permissions.packages: write` in the workflow).

Local `gh` tokens often lack `write:packages`; package publish is intended to run in GitHub Actions.

### Public URLs

| What | URL |
|------|-----|
| Always-latest APK | https://quepii.129.159.236.124.nip.io/downloads/quepii.apk |
| Example release | https://github.com/JustineBijuPaul/quepii/releases |
| GitHub Package | `@justinebijupaul/quepii-android` (pointer metadata) |
