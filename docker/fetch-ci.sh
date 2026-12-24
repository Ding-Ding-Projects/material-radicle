#!/bin/sh
# Installs Radicle CI: radicle-ci-broker (cib, cibtool), its native adapter (radicle-native-ci) and
# rad-job from radicle-job, which reads the job records (xyz.radworks.job) of every node.
# First it looks for release binaries on files.radicle.dev, checked against their published .sha256
# files the same way fetch-radicle.sh checks Radicle. When no binary release is published, it builds
# the pinned versions from crates.io with `cargo install --locked`; cargo checks every downloaded
# crate against the checksum in the crates.io index and in the crate's own Cargo.lock.
# The way it was installed is written to $OUT/RADICLE-CI-SOURCE.txt.
set -eu
CIB_VERSION=${CIB_VERSION:-0.32.1}
NATIVE_VERSION=${NATIVE_VERSION:-0.14.0}
JOB_VERSION=${JOB_VERSION:-0.7.0}
ARCH=$(uname -m)
TARGET="${ARCH}-unknown-linux-musl"
OUT=${1:-/usr/local/bin}
BASE=https://files.radicle.dev/releases
mkdir -p "$OUT"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

binary() { # $1 = folder and archive prefix, $2 = version. Succeeds only with a verified archive.
  name="$1"; version="$2"
  file="${name}-${version}-${TARGET}.tar.xz"
  for url in "$BASE/$name/$version/$file" "$BASE/$name/latest/$file"; do
    if curl -fsSL "$url" -o "$WORK/$file" 2>/dev/null && curl -fsSL "$url.sha256" -o "$WORK/$file.sha256" 2>/dev/null; then
      expected=$(cut -d' ' -f1 "$WORK/$file.sha256")
      actual=$(sha256sum "$WORK/$file" | cut -d' ' -f1)
      [ "$expected" = "$actual" ] || { echo "Checksum mismatch for $file"; exit 1; }
      echo "Checksum verified for $file: $actual"
      mkdir -p "$WORK/x-$name"
      tar -xJf "$WORK/$file" -C "$WORK/x-$name"
      find "$WORK/x-$name" -type f -perm -u+x -exec cp {} "$OUT/" \;
      return 0
    fi
  done
  return 1
}

if binary radicle-ci-broker "$CIB_VERSION" && binary radicle-native-ci "$NATIVE_VERSION" && binary radicle-job "$JOB_VERSION"; then
  echo "release binaries from files.radicle.dev, checked with .sha256" > "$OUT/RADICLE-CI-SOURCE.txt"
else
  echo "No published binaries for radicle-ci-broker $CIB_VERSION, radicle-native-ci $NATIVE_VERSION and radicle-job $JOB_VERSION; building them from crates.io."
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q
  apt-get install -y -q --no-install-recommends build-essential pkg-config zlib1g-dev git >/dev/null
  export RUSTUP_HOME="$WORK/rustup" CARGO_HOME="$WORK/cargo"
  curl -fsSL https://sh.rustup.rs -o "$WORK/rustup.sh"
  sh "$WORK/rustup.sh" -y -q --profile minimal --no-modify-path
  "$CARGO_HOME/bin/cargo" install --locked --root "$WORK/ci" radicle-ci-broker --version "$CIB_VERSION"
  "$CARGO_HOME/bin/cargo" install --locked --root "$WORK/ci" radicle-native-ci --version "$NATIVE_VERSION"
  "$CARGO_HOME/bin/cargo" install --locked --root "$WORK/ci" radicle-job --version "$JOB_VERSION"
  cp "$WORK/ci/bin/cib" "$WORK/ci/bin/cibtool" "$WORK/ci/bin/radicle-native-ci" "$WORK/ci/bin/rad-job" "$OUT/"
  echo "built from crates.io with cargo install --locked (radicle-ci-broker $CIB_VERSION, radicle-native-ci $NATIVE_VERSION, radicle-job $JOB_VERSION)" > "$OUT/RADICLE-CI-SOURCE.txt"
fi
for b in cib cibtool radicle-native-ci rad-job; do [ -x "$OUT/$b" ] || { echo "Missing $b after install"; ls -la "$OUT"; exit 1; }; done
"$OUT/cib" --version
"$OUT/radicle-native-ci" --version || true
cat "$OUT/RADICLE-CI-SOURCE.txt"
