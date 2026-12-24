#!/usr/bin/env sh
# build-installer.sh - build the Linux installers (.deb, .rpm) and portable apps (AppImage,
# tar.gz) of Material Radicle and Material Radicle Deploy, then publish them as a GitHub release.
#
#   ./build-installer.sh                build, check and publish a release with gh
#   ./build-installer.sh --silent       no questions (also -s, or SILENT=1)
#   ./build-installer.sh --no-publish   build and check only, make no release
#
# The desktop app carries Radicle (rad, radicle-node, git-remote-rad, radicle-httpd), downloaded
# by docker/fetch-radicle.sh and checked against the published .sha256 files. Set RADICLE_BIN_DIR
# to a folder that already has those programs to use them instead. Nothing is signed.
set -eu
ROOT=$(cd "$(dirname "$0")" && pwd)
PUBLISH=1
for a in "$@"; do
  case "$a" in
    --no-publish) PUBLISH=0 ;;
    -s|--silent|/s) SILENT=1 ;;
    *) echo "Unknown option: $a"; exit 2 ;;
  esac
done
export SILENT=${SILENT:-0}
"$ROOT/build.sh" --silent
VERSION=$(sed -n 's/.*"version": "\([0-9.]*\)".*/\1/p' "$ROOT/dependencies.json" | sed -n 2p)
export PATH="${XDG_DATA_HOME:-$HOME/.local/share}/material-radicle/deps/node-v$VERSION-linux-x64/bin:$PATH"
cd "$ROOT"

echo "==> Radicle for the desktop app"
rm -rf desktop/radicle-bin && mkdir -p desktop/radicle-bin
if [ -n "${RADICLE_BIN_DIR:-}" ]; then
  for b in rad radicle-node git-remote-rad radicle-httpd; do
    [ -x "$RADICLE_BIN_DIR/$b" ] || { echo "FAILED: $RADICLE_BIN_DIR/$b is missing"; exit 1; }
    cp "$RADICLE_BIN_DIR/$b" desktop/radicle-bin/
  done
  echo "    Taken from $RADICLE_BIN_DIR"
else
  sh docker/fetch-radicle.sh "$ROOT/desktop/radicle-bin"
fi

# electron-builder makes the .rpm with rpmbuild. It is installed when it is missing and this
# computer can install packages without a question; otherwise the .rpm is left out and that is said.
TARGETS="deb rpm AppImage tar.gz"
if ! command -v rpmbuild >/dev/null 2>&1; then
  if command -v apt-get >/dev/null 2>&1 && { [ "$(id -u)" = 0 ] || sudo -n true 2>/dev/null; }; then
    echo "==> Installing rpm (for rpmbuild)"
    if [ "$(id -u)" = 0 ]; then apt-get install -y -q rpm >/dev/null || true; else sudo -n apt-get install -y -q rpm >/dev/null || true; fi
  fi
  command -v rpmbuild >/dev/null 2>&1 || { echo "    rpmbuild is not available, so no .rpm is built this time."; TARGETS="deb AppImage tar.gz"; }
fi

export CSC_IDENTITY_AUTO_DISCOVERY=false
echo "==> Building the desktop app: $TARGETS"
(cd desktop && npx electron-builder --linux $TARGETS --publish never)
echo "==> Building the deploy app: $TARGETS"
(cd deployer && npx electron-builder --linux $TARGETS --publish never)

FILES=""
PATTERNS="*-linux-*.deb *-linux-*.AppImage *-linux-*-portable.tar.gz"
case "$TARGETS" in *rpm*) PATTERNS="$PATTERNS *-linux-*.rpm" ;; esac
for app in desktop deployer; do
  for pattern in $PATTERNS; do
    # shellcheck disable=SC2086
    f=$(ls -1 "$app"/release/$pattern 2>/dev/null | head -1 || true)
    [ -n "$f" ] || { echo "FAILED: $app made no file like $pattern"; exit 1; }
    FILES="$FILES $f"
  done
done
# The desktop packages must carry Radicle.
tar -tzf desktop/release/*-linux-*-portable.tar.gz | grep -q 'resources/radicle/bin/rad$' || { echo "FAILED: the portable desktop app has no Radicle"; exit 1; }

echo "==> Built files (unsigned)"
SUMS=desktop/release/SHA256SUMS-linux.txt
: > "$SUMS"
for f in $FILES; do (cd "$(dirname "$f")" && sha256sum "$(basename "$f")") >> "$SUMS"; echo "    $f"; done
cat "$SUMS"

[ "$PUBLISH" = 1 ] || { echo "==> Not publishing (--no-publish)"; exit 0; }
echo "==> Publishing a GitHub release"
[ -z "$(git status --porcelain)" ] || { echo "FAILED: the working tree has uncommitted changes. Commit or stash them first."; exit 1; }
HEAD=$(git rev-parse HEAD)
git fetch origin --quiet
[ -n "$(git branch -r --contains "$HEAD")" ] || { echo "FAILED: HEAD is not pushed. Push it first."; exit 1; }
APPV=$(node -p "require('./desktop/package.json').version")
TAG="desktop-linux-v$APPV-local-$(echo "$HEAD" | cut -c1-12)"
if gh release view "$TAG" >/dev/null 2>&1; then echo "FAILED: release $TAG already exists."; exit 1; fi
# shellcheck disable=SC2086
gh release create "$TAG" --target "$HEAD" --title "Desktop $APPV for Linux (local build)" \
  --notes "Material Radicle desktop and Material Radicle Deploy $APPV for Linux, built locally with build-installer.sh from $HEAD. Unsigned." $FILES "$SUMS"
gh release view "$TAG" --json assets --jq '.assets[].name'
