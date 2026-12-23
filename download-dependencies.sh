#!/usr/bin/env sh
# Fetches the pinned Node into ~/.local/share/material-radicle/deps and checks its SHA-256.
set -eu
ROOT=$(cd "$(dirname "$0")" && pwd)
DEPS="${XDG_DATA_HOME:-$HOME/.local/share}/material-radicle/deps"
VERSION=$(node -e "console.log(require('$ROOT/dependencies.json').node.version)" 2>/dev/null || sed -n 's/.*"version": "\([0-9.]*\)".*/\1/p' "$ROOT/dependencies.json" | sed -n 2p)
URL="https://nodejs.org/dist/v$VERSION/node-v$VERSION-linux-x64.tar.xz"
SHA=$(sed -n 's/.*linux-x64.*"sha256": "\([0-9a-f]*\)".*/\1/p' "$ROOT/dependencies.json")
TARGET="$DEPS/node-v$VERSION-linux-x64"
echo "==> Node $VERSION"
if [ -x "$TARGET/bin/node" ]; then echo "    Already present at $TARGET"; exit 0; fi
mkdir -p "$DEPS"
curl -fsSL "$URL" -o "$DEPS/node.tar.xz.part"
ACTUAL=$(sha256sum "$DEPS/node.tar.xz.part" | cut -d' ' -f1)
[ "$ACTUAL" = "$SHA" ] || { rm -f "$DEPS/node.tar.xz.part"; echo "FAILED: checksum mismatch ($ACTUAL)"; exit 1; }
tar -xJf "$DEPS/node.tar.xz.part" -C "$DEPS"
rm -f "$DEPS/node.tar.xz.part"
echo "    Installed to $TARGET"
