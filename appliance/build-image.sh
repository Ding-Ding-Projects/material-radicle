#!/bin/sh
# Builds the Material Radicle appliance: an Ubuntu 26.04 cloud image with the Radicle node,
# radicle-httpd and Material Radicle installed as a systemd service that starts on boot.
#   sudo appliance/build-image.sh <docker image> <output folder>
set -eu
IMAGE=${1:?docker image with the host build}
OUT=${2:?output folder}
HERE=$(cd "$(dirname "$0")" && pwd)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$OUT"

BASE=https://cloud-images.ubuntu.com/resolute/current
NAME=resolute-server-cloudimg-amd64.img
echo "==> Downloading $NAME"
curl -fsSL "$BASE/SHA256SUMS" -o "$WORK/SHA256SUMS"
curl -fsSL "$BASE/$NAME" -o "$WORK/$NAME"
expected=$(grep " \*\?$NAME\$" "$WORK/SHA256SUMS" | cut -d' ' -f1)
actual=$(sha256sum "$WORK/$NAME" | cut -d' ' -f1)
[ -n "$expected" ] && [ "$expected" = "$actual" ] || { echo "Checksum mismatch for $NAME"; exit 1; }
echo "    Checksum verified: $actual"

echo "==> Taking the app, Radicle and Node out of $IMAGE"
cid=$(docker create "$IMAGE")
mkdir -p "$WORK/root/opt/material-radicle" "$WORK/root/usr/local/bin"
docker cp "$cid:/app/." "$WORK/root/opt/material-radicle/"
for b in rad radicle-node git-remote-rad radicle-httpd node cib cibtool radicle-native-ci rad-job; do docker cp "$cid:/usr/local/bin/$b" "$WORK/root/usr/local/bin/$b"; done
docker cp "$cid:/entrypoint.sh" "$WORK/root/opt/material-radicle/entrypoint.sh"
docker rm "$cid" >/dev/null
cp "$HERE/material-radicle.service" "$WORK/material-radicle.service"
cp "$HERE/issue" "$WORK/issue"
cp "$HERE/50-material-radicle-dhcp.yaml" "$WORK/50-material-radicle-dhcp.yaml"
tar -C "$WORK/root" -cf "$WORK/payload.tar" .

# Name lookups often fail inside the disk while it is built on GitHub's runners, so the packages are
# downloaded in a container, where the network works, and installed offline. apt chooses them against
# the disk's own list of installed packages, so they fit it, and checks their signatures as usual.
echo "==> Downloading the system packages"
mkdir -p "$WORK/debs/partial" "$WORK/state"
virt-copy-out -a "$WORK/$NAME" /var/lib/dpkg/status "$WORK/state"
[ -s "$WORK/state/status" ]
docker run --rm -v "$WORK/debs:/debs" -v "$WORK/state:/state" ubuntu:26.04 sh -ec '
  apt-get -q -o Acquire::Retries=5 update
  apt-get -q -y -o Acquire::Retries=5 -o APT::Sandbox::User=root -o Dir::State::status=/state/status -o Dir::Cache::archives=/debs --download-only install git openssh-client ca-certificates openjdk-25-jre-headless'
rm -rf "$WORK/debs/partial" "$WORK/debs/lock"
ls "$WORK/debs"/openjdk-25-jre-headless_*.deb >/dev/null

echo "==> Building the disk"
qemu-img convert -O qcow2 "$WORK/$NAME" "$WORK/disk.qcow2"
qemu-img resize "$WORK/disk.qcow2" 12G
virt-customize -a "$WORK/disk.qcow2" --no-network \
  --run-command 'growpart /dev/sda 1 || true; resize2fs /dev/sda1 || true' \
  --copy-in "$WORK/debs:/var/tmp" \
  --run-command 'export DEBIAN_FRONTEND=noninteractive; mkdir -p /var/tmp/no-lists/partial; apt-get install -y -q -o Dir::Etc::sourcelist=/dev/null -o Dir::Etc::sourceparts=/dev/null -o Dir::State::lists=/var/tmp/no-lists -o Dpkg::Options::=--force-confold /var/tmp/debs/*.deb && rm -rf /var/tmp/debs /var/tmp/no-lists' \
  --run-command 'git --version && java -version && test -s /etc/ssl/certs/ca-certificates.crt' \
  --tar-in "$WORK/payload.tar:/" \
  --upload "$WORK/material-radicle.service:/etc/systemd/system/material-radicle.service" \
  --upload "$WORK/issue:/etc/issue" \
  --upload "$WORK/50-material-radicle-dhcp.yaml:/etc/netplan/50-material-radicle-dhcp.yaml" \
  --run-command 'chmod 600 /etc/netplan/50-material-radicle-dhcp.yaml' \
  --run-command 'mkdir -p /etc/cloud/cloud.cfg.d && printf "network: {config: disabled}\n" > /etc/cloud/cloud.cfg.d/99-disable-network-config.cfg' \
  --run-command 'useradd --system --home /var/lib/radicle --create-home --shell /usr/sbin/nologin radicle' \
  --run-command 'chmod 0755 /usr/local/bin/rad /usr/local/bin/radicle-node /usr/local/bin/git-remote-rad /usr/local/bin/radicle-httpd /usr/local/bin/node /usr/local/bin/cib /usr/local/bin/cibtool /usr/local/bin/radicle-native-ci /usr/local/bin/rad-job' \
  --run-command 'systemctl enable material-radicle.service' \
  --run-command 'mkdir -p /etc/cloud/cloud.cfg.d && printf "datasource_list: [ NoCloud, None ]\n" > /etc/cloud/cloud.cfg.d/90-material-radicle.cfg' \
  --hostname material-radicle \
  --timezone UTC

echo "==> Writing the outputs"
qemu-img convert -c -O qcow2 "$WORK/disk.qcow2" "$OUT/material-radicle-appliance.qcow2"
qemu-img convert -O raw "$WORK/disk.qcow2" "$WORK/disk.img"
zstd -q -T0 -19 "$WORK/disk.img" -o "$OUT/material-radicle-appliance.img.zst"
cd "$OUT"
for f in material-radicle-appliance.qcow2 material-radicle-appliance.img.zst; do
  size=$(stat -c %s "$f")
  if [ "$size" -gt 2000000000 ]; then split -b 1900M -d -a 2 "$f" "$f.part-"; rm "$f"; fi
done
sha256sum material-radicle-appliance.* > APPLIANCE-SHA256SUMS.txt
cat APPLIANCE-SHA256SUMS.txt
