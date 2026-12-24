#!/usr/bin/env sh
# build.sh - take a bare checkout to the runnable desktop app on Linux (and macOS).
#
#   ./build.sh               fetch tools, test, build the web app and both desktop apps
#   ./build.sh --silent      no questions (also -s, or SILENT=1)
#   ./build.sh --run         start the desktop app afterwards, only if the build succeeded
#
# It fetches the pinned Node into your user folder (checked against its SHA-256), so it needs no
# administrator rights, and stops with a non-zero exit code at the first real failure. Nothing is signed.
set -eu
ROOT=$(cd "$(dirname "$0")" && pwd)
RUN=0
for a in "$@"; do
  case "$a" in
    --run|/run) RUN=1 ;;
    -s|--silent|/s) SILENT=1 ;;
    --no-publish) ;;
    *) echo "Unknown option: $a"; exit 2 ;;
  esac
done
[ "${RUN_AFTER_BUILD:-0}" = 1 ] && RUN=1
export SILENT=${SILENT:-0}
"$ROOT/download-dependencies.sh"
VERSION=$(sed -n 's/.*"version": "\([0-9.]*\)".*/\1/p' "$ROOT/dependencies.json" | sed -n 2p)
case "$(uname -s)" in Darwin) ;; *) export PATH="${XDG_DATA_HOME:-$HOME/.local/share}/material-radicle/deps/node-v$VERSION-linux-x64/bin:$PATH" ;; esac
cd "$ROOT"
echo "==> Installing packages (npm ci)"
npm ci --no-audit --no-fund
echo "==> Testing"
npm test
echo "==> Building the web app"
npm run build -w ui
echo "==> Building the desktop app (unpacked)"
(cd desktop && npm run prepare-ui && npx electron-builder --linux --dir --publish never)
echo "==> Building the deploy app (unpacked)"
(cd deployer && npm run prepare-app && npx electron-builder --linux --dir --publish never)
echo "==> Built desktop/release/linux-unpacked and deployer/release/linux-unpacked"
if [ "$RUN" = 1 ]; then ./desktop/release/linux-unpacked/material-radicle-desktop & fi
