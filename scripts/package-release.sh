#!/usr/bin/env bash
# Builds the extension and the Keychain helper, then zips them into release/restrack-<version>.zip for sharing.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="$(node -p "require('$ROOT/package.json').version")"
NAME="restrack-$VERSION"
# The folder inside the zip keeps the same name across versions, so users update by replacing it in place.
APP_FOLDER="restrack"
STAGE_ROOT="$ROOT/release/$NAME"
STAGE="$STAGE_ROOT/$APP_FOLDER"
ARCHIVE="$ROOT/release/$NAME.zip"
HOST_BINARY="$ROOT/native-host/build/restrack-keychain-host"

echo "Packaging $NAME"
cd "$ROOT"
npm run typecheck
npm test
npm run build

if ! bash native-host/scripts/build.sh; then
  echo "Keychain helper build failed. Fix the Xcode Command Line Tools (see docs/SHARING.md) and run again." >&2
  exit 1
fi

rm -rf "$STAGE_ROOT" "$ARCHIVE"
mkdir -p "$STAGE/native-host/scripts"
cp -R dist "$STAGE/extension"
cp "$HOST_BINARY" native-host/install.sh native-host/uninstall.sh "$STAGE/native-host/"
cp -R native-host/Sources "$STAGE/native-host/"
cp native-host/scripts/build.sh "$STAGE/native-host/scripts/"
cp docs/INSTALL.md "$STAGE/INSTALL.md"
chmod +x "$STAGE/native-host/"*.sh "$STAGE/native-host/scripts/build.sh"

(cd "$STAGE_ROOT" && zip -qr "$ARCHIVE" "$APP_FOLDER")
echo "Created $ARCHIVE"
