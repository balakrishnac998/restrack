#!/usr/bin/env bash
# Removes the Restrack Keychain helper registration. Stored keys stay in Keychain Access under
# "dev.restrack.provider-keys"; delete them there if you no longer need them.
set -euo pipefail

HOST_NAME="dev.restrack.keychain"
INSTALL_DIR="$HOME/Library/Application Support/Restrack"

find "$HOME/Library/Application Support" -maxdepth 4 -path "*NativeMessagingHosts/$HOST_NAME.json" -print -delete
rm -rf "$INSTALL_DIR"
echo "Restrack Keychain helper removed."
