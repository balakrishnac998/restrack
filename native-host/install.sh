#!/usr/bin/env bash
# Installs the Restrack Keychain helper and registers it with every Chromium browser found on this Mac.
set -euo pipefail

HOST_NAME="dev.restrack.keychain"
EXTENSION_ID="illndpbdppneimofphbdnggbcbfemjjh"
BINARY_NAME="restrack-keychain-host"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALL_DIR="$HOME/Library/Application Support/Restrack"
INSTALLED_BINARY="$INSTALL_DIR/$BINARY_NAME"

BROWSER_DIRS=(
  "Google/Chrome"
  "Google/Chrome Beta"
  "Google/Chrome Canary"
  "Chromium"
  "BraveSoftware/Brave-Browser"
  "Microsoft Edge"
  "Vivaldi"
  "Arc/User Data"
)

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "The Restrack Keychain helper only supports macOS." >&2
  exit 1
fi

if [[ -x "$SCRIPT_DIR/$BINARY_NAME" ]]; then
  SOURCE_BINARY="$SCRIPT_DIR/$BINARY_NAME"
elif [[ -x "$SCRIPT_DIR/build/$BINARY_NAME" ]]; then
  SOURCE_BINARY="$SCRIPT_DIR/build/$BINARY_NAME"
else
  echo "No prebuilt helper found; building from source (needs Xcode Command Line Tools)..."
  bash "$SCRIPT_DIR/scripts/build.sh"
  SOURCE_BINARY="$SCRIPT_DIR/build/$BINARY_NAME"
fi

mkdir -p "$INSTALL_DIR"
cp "$SOURCE_BINARY" "$INSTALLED_BINARY"
chmod 755 "$INSTALLED_BINARY"
xattr -d com.apple.quarantine "$INSTALLED_BINARY" 2>/dev/null || true
codesign --force --sign - "$INSTALLED_BINARY" >/dev/null

MANIFEST=$(cat <<JSON
{
  "name": "$HOST_NAME",
  "description": "Restrack Keychain helper",
  "path": "$INSTALLED_BINARY",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://$EXTENSION_ID/"]
}
JSON
)

REGISTERED=0
for BROWSER in "${BROWSER_DIRS[@]}"; do
  BROWSER_ROOT="$HOME/Library/Application Support/$BROWSER"
  if [[ -d "$BROWSER_ROOT" ]]; then
    mkdir -p "$BROWSER_ROOT/NativeMessagingHosts"
    printf '%s\n' "$MANIFEST" > "$BROWSER_ROOT/NativeMessagingHosts/$HOST_NAME.json"
    echo "Registered with $BROWSER"
    REGISTERED=$((REGISTERED + 1))
  fi
done

if [[ "$REGISTERED" -eq 0 ]]; then
  echo "No supported browser profile folder was found. Open Chrome once, then run this script again." >&2
  exit 1
fi

echo "Done. Reload the Restrack extension, then open Settings > Keychain to check the connection."
