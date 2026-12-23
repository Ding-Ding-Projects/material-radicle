#!/bin/sh
# Downloads the Radicle binaries (rad, radicle-node, git-remote-rad, radicle-httpd) for this
# platform from files.radicle.dev and checks each archive against its published .sha256 file.
set -eu
ARCH=$(uname -m)
TARGET="${ARCH}-unknown-linux-musl"
OUT=${1:-/usr/local/bin}
BASE=https://files.radicle.dev/releases
mkdir -p "$OUT"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

fetch() { # $1 = release folder url, $2 = archive name prefix
  url="$1"; prefix="$2"
  version=$(curl -fsSL "$url/latest/radicle.json" 2>/dev/null | sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' | head -1 || true)
  if [ -z "$version" ]; then
    version=$(curl -fsSL "$url/latest/" | grep -o "${prefix}-[0-9][0-9.]*-${TARGET}.tar.xz" | head -1 | sed "s/${prefix}-\(.*\)-${TARGET}.tar.xz/\1/" || true)
  fi
  if [ -z "$version" ]; then echo "Could not find the latest $prefix version at $url/latest/"; curl -fsSL "$url/latest/" | head -50 || true; exit 1; fi
  file="${prefix}-${version}-${TARGET}.tar.xz"
  echo "Downloading $file"
  curl -fsSL "$url/latest/$file" -o "$WORK/$file"
  if curl -fsSL "$url/latest/$file.sha256" -o "$WORK/$file.sha256"; then
    expected=$(cut -d' ' -f1 "$WORK/$file.sha256")
    actual=$(sha256sum "$WORK/$file" | cut -d' ' -f1)
    [ "$expected" = "$actual" ] || { echo "Checksum mismatch for $file"; exit 1; }
    echo "Checksum verified: $actual"
  else
    echo "No .sha256 published for $file; refusing to continue."; exit 1
  fi
  mkdir -p "$WORK/x-$prefix"
  tar -xJf "$WORK/$file" -C "$WORK/x-$prefix"
  find "$WORK/x-$prefix" -type f -perm -u+x -exec cp {} "$OUT/" \;
}

fetch "$BASE" radicle
fetch "$BASE/radicle-httpd" radicle-httpd
for b in rad radicle-node git-remote-rad radicle-httpd; do
  command -v "$OUT/$b" >/dev/null 2>&1 || [ -x "$OUT/$b" ] || { echo "Missing $b after download"; ls -la "$OUT"; exit 1; }
done
"$OUT/rad" --version
"$OUT/radicle-httpd" --version || true
