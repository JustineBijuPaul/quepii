#!/usr/bin/env bash
# Build a release APK for Quepii Android.
# Uses a standalone npm install (flat node_modules) so Metro can resolve Expo deps.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MOBILE_SRC="$ROOT/apps/mobile"
OUT_DIR="$ROOT/dist/apk"
STAGE="$ROOT/dist/mobile-standalone"
mkdir -p "$OUT_DIR" "$STAGE"

export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
export NODE_ENV=production
export CI=1
export EXPO_PUBLIC_API_URL="${EXPO_PUBLIC_API_URL:-https://quepii.129.225.113.86.nip.io/api}"

echo "==> building shared packages"
cd "$ROOT"
pnpm --filter @quepii/types build
pnpm --filter @quepii/crypto build
pnpm --filter @quepii/shared build
pnpm --filter @quepii/api-client build
echo "EXPO_PUBLIC_API_URL=$EXPO_PUBLIC_API_URL"

echo "==> staging standalone mobile project"
rm -rf "$STAGE"
mkdir -p "$STAGE"
rsync -a \
  --exclude node_modules \
  --exclude android \
  --exclude ios \
  --exclude .expo \
  --exclude dist \
  "$MOBILE_SRC/" "$STAGE/"

# Rewrite workspace deps to local file paths for npm
python3 - <<PY
import json
from pathlib import Path
root = Path("$ROOT")
stage = Path("$STAGE")
pkg = json.loads((stage / "package.json").read_text())
pkg["name"] = "quepii-mobile"
pkg["dependencies"]["@quepii/types"] = "file:./vendor/types"
pkg["dependencies"]["@quepii/crypto"] = "file:./vendor/crypto"
pkg["dependencies"]["@quepii/shared"] = "file:./vendor/shared"
pkg["dependencies"]["@quepii/api-client"] = "file:./vendor/api-client"
pkg["dependencies"]["query-string"] = "9.1.1"
pkg["dependencies"]["react-native-web"] = "0.19.13"
# Avoid pulling web's react-dom@19 into the mobile graph
pkg["dependencies"].pop("react-dom", None)
(stage / "package.json").write_text(json.dumps(pkg, indent=2) + "\n")

import shutil
for name in ("types", "crypto", "shared", "api-client"):
    src = root / "packages" / name
    dst = stage / "vendor" / name
    if dst.exists():
        shutil.rmtree(dst)
    shutil.copytree(src, dst, ignore=shutil.ignore_patterns("node_modules", ".turbo", "**/*.test.ts"))
    # ensure package.json points at dist
    p = json.loads((dst / "package.json").read_text())
    p.pop("devDependencies", None)
    # strip workspace deps
    deps = p.get("dependencies", {})
    for k in list(deps):
        if str(deps[k]).startswith("workspace:"):
            if k == "@quepii/types":
                deps[k] = "file:../types"
            elif k == "@quepii/crypto":
                deps[k] = "file:../crypto"
            elif k == "@quepii/shared":
                deps[k] = "file:../shared"
            else:
                deps.pop(k)
    p["dependencies"] = deps
    (dst / "package.json").write_text(json.dumps(p, indent=2) + "\n")
print("staged", stage)
PY

cd "$STAGE"
printf 'EXPO_PUBLIC_API_URL=%s\n' "$EXPO_PUBLIC_API_URL" > .env
echo "==> npm install (flat)"
rm -rf node_modules package-lock.json
npm install --legacy-peer-deps --no-fund --no-audit

echo "==> expo prebuild"
npx expo prebuild --platform android

# Persist signing key across rebuilds — regenerating breaks upgrades ("package invalid").
SIGNING_DIR="$ROOT/.signing"
mkdir -p "$SIGNING_DIR"
PERSISTED_KEYSTORE="$SIGNING_DIR/quepii-release.keystore"
KEYSTORE="$STAGE/android/app/quepii-release.keystore"
if [[ ! -f "$PERSISTED_KEYSTORE" ]]; then
  echo "==> generating persisted release keystore at .signing/"
  keytool -genkeypair -v \
    -storetype PKCS12 \
    -keystore "$PERSISTED_KEYSTORE" \
    -alias quepii \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass quepii-release \
    -keypass quepii-release \
    -dname "CN=Quepii, OU=Mobile, O=Quepii, L=Internet, ST=NA, C=US"
fi
cp -f "$PERSISTED_KEYSTORE" "$KEYSTORE"

GRADLE_PROPS="$STAGE/android/gradle.properties"
if ! grep -q 'QUEPII_UPLOAD_STORE_FILE' "$GRADLE_PROPS" 2>/dev/null; then
  cat >> "$GRADLE_PROPS" <<'EOF'

QUEPII_UPLOAD_STORE_FILE=quepii-release.keystore
QUEPII_UPLOAD_KEY_ALIAS=quepii
QUEPII_UPLOAD_STORE_PASSWORD=quepii-release
QUEPII_UPLOAD_KEY_PASSWORD=quepii-release
EOF
fi

APP_GRADLE="$STAGE/android/app/build.gradle"
python3 - "$APP_GRADLE" <<'PY'
from pathlib import Path
import sys
path = Path(sys.argv[1])
text = path.read_text()
if "QUEPII_UPLOAD_STORE_FILE" in text:
    print("signing already configured")
else:
    text = text.replace(
        """    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }""",
        """    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
        release {
            if (project.hasProperty('QUEPII_UPLOAD_STORE_FILE')) {
                storeFile file(QUEPII_UPLOAD_STORE_FILE)
                storePassword QUEPII_UPLOAD_STORE_PASSWORD
                keyAlias QUEPII_UPLOAD_KEY_ALIAS
                keyPassword QUEPII_UPLOAD_KEY_PASSWORD
            }
        }
    }""",
        1,
    )
    text = text.replace(
        """        release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug
""",
        """        release {
            signingConfig signingConfigs.release
""",
        1,
    )
    path.write_text(text)
    print("patched", path)
PY

echo "==> gradle assembleRelease"
cd "$STAGE/android"
chmod +x ./gradlew
./gradlew assembleRelease --no-daemon

APK_SRC="$(find "$STAGE/android/app/build/outputs/apk/release" -name '*.apk' | head -n 1)"
if [[ -z "$APK_SRC" ]]; then
  echo "APK not found" >&2
  exit 1
fi

VERSION="$(node -p "require('$MOBILE_SRC/package.json').version")"
STAMP="$(date -u +%Y%m%d%H%M%S)"
STABLE="$OUT_DIR/quepii.apk"
VERSIONED="$OUT_DIR/quepii-${VERSION}-${STAMP}.apk"
cp -f "$APK_SRC" "$STABLE"
cp -f "$APK_SRC" "$VERSIONED"
mkdir -p "$ROOT/apps/web/public/downloads"
cp -f "$STABLE" "$ROOT/apps/web/public/downloads/quepii.apk"
ls -lh "$STABLE" "$VERSIONED"
echo "APK_PATH=$STABLE"
echo "APK_VERSIONED=$VERSIONED"
