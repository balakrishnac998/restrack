#!/usr/bin/env bash
# Builds a universal (Apple Silicon + Intel) Keychain helper binary into native-host/build/.
set -euo pipefail

HOST_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE="$HOST_DIR/Sources/main.swift"
BUILD_DIR="$HOST_DIR/build"
BINARY_NAME="restrack-keychain-host"
MIN_MACOS="12.0"

mkdir -p "$BUILD_DIR"
for ARCH in arm64 x86_64; do
  echo "Building ${ARCH}..."
  swiftc -O -target "$ARCH-apple-macos$MIN_MACOS" "$SOURCE" -o "$BUILD_DIR/$BINARY_NAME-$ARCH"
done

lipo -create "$BUILD_DIR/$BINARY_NAME-arm64" "$BUILD_DIR/$BINARY_NAME-x86_64" -output "$BUILD_DIR/$BINARY_NAME"
rm -f "$BUILD_DIR/$BINARY_NAME-arm64" "$BUILD_DIR/$BINARY_NAME-x86_64"
codesign --force --sign - "$BUILD_DIR/$BINARY_NAME"
echo "Built $BUILD_DIR/$BINARY_NAME"
