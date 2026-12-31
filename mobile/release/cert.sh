#!/bin/sh
# Prints whose key signed the app. Android installs a new version over an old one only when both have
# the same key, so once android-cert.txt names it, an app with any other key is never published.
set -eu
want="$(dirname "$0")/android-cert.txt"
sdk=$(ls -d "$ANDROID_HOME"/build-tools/*/ | sort -V | tail -1)
got=$("${sdk}apksigner" verify --print-certs "$1" | sed -n 's/^.*certificate SHA-256 digest: //p' | head -1)
echo "Signed by certificate $got, lasting key: ${PHONE_KEPT_KEY:-false}"
[ -n "$got" ] || exit 1
[ ! -f "$want" ] || [ "$got" = "$(tr -d '[:space:]' < "$want")" ] || { echo "::error::This is not the key of the versions people have. Check the secret PHONE_SIGNING_SEED."; exit 1; }
