#!/usr/bin/env sh
# Linux and macOS: fetch tools, test, build the web app and the desktop app. --run starts it after.
set -eu
ROOT=$(cd "$(dirname "$0")" && pwd)
"$ROOT/download-dependencies.sh"
VERSION=$(sed -n 's/.*"version": "\([0-9.]*\)".*/\1/p' "$ROOT/dependencies.json" | sed -n 2p)
export PATH="${XDG_DATA_HOME:-$HOME/.local/share}/material-radicle/deps/node-v$VERSION-linux-x64/bin:$PATH"
cd "$ROOT"
npm ci --no-audit --no-fund
npm test
npm run build -w ui
(cd desktop && npm run prepare-ui && npx electron-builder --linux --dir --publish never)
echo "==> Built desktop/release/linux-unpacked"
if [ "${1:-}" = "--run" ]; then ./desktop/release/linux-unpacked/material-radicle-desktop & fi
