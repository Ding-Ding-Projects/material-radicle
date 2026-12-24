#!/bin/sh
# Builds the Material Radicle appliance for Raspberry Pi 4 and 5: Ubuntu's official 26.04 Raspberry
# Pi server image with the Radicle node, radicle-httpd and Material Radicle installed as a service.
# Run it as root on an arm64 Linux machine (the changes are made in a chroot, without emulation).
#   sudo appliance/build-arm64.sh <arm64 docker image> <output folder>
set -eu
IMAGE=${1:?docker image with the host build}
OUT=${2:?output folder}
HERE=$(cd "$(dirname "$0")" && pwd)
WORK=$(mktemp -d)
ROOT=$WORK/root
LOOP=
cleanup() {
  if mountpoint -q "$ROOT"; then umount -R "$ROOT" || true; fi
  if [ -n "$LOOP" ]; then losetup -d "$LOOP" || true; fi
  rm -rf --one-file-system "$WORK"
}
trap cleanup EXIT
mkdir -p "$OUT" "$ROOT" "$WORK/payload/opt/material-radicle" "$WORK/payload/usr/local/bin"
[ "$(uname -m)" = aarch64 ] || { echo "This script needs an arm64 machine."; exit 1; }

# Pinned: a new point release is taken by changing these two lines.
NAME=ubuntu-26.04.1-preinstalled-server-arm64+raspi.img.xz
SHA256=d59ef9c6e85b906995501f166d00726ab80b59be7b65cdeac0fa31b996053e13
echo "==> Downloading $NAME"
curl -fsSL "https://cdimage.ubuntu.com/releases/26.04/release/$NAME" -o "$WORK/$NAME"
echo "$SHA256  $WORK/$NAME" | sha256sum -c -

echo "==> Taking the app, Radicle and Node out of $IMAGE"
cid=$(docker create "$IMAGE")
docker cp "$cid:/app/." "$WORK/payload/opt/material-radicle/"
for b in rad radicle-node git-remote-rad radicle-httpd node cib cibtool radicle-native-ci rad-job; do docker cp "$cid:/usr/local/bin/$b" "$WORK/payload/usr/local/bin/$b"; done
docker cp "$cid:/entrypoint.sh" "$WORK/payload/opt/material-radicle/entrypoint.sh"
docker rm "$cid" >/dev/null

echo "==> Opening the disk"
xz -dc "$WORK/$NAME" > "$WORK/disk.img"
truncate -s +3G "$WORK/disk.img"
echo ', +' | sfdisk --no-reread -N 2 "$WORK/disk.img"
LOOP=$(losetup -Pf --show "$WORK/disk.img")
e2fsck -fy "${LOOP}p2" || [ $? -le 1 ]
resize2fs "${LOOP}p2"
mount "${LOOP}p2" "$ROOT"
# The image may leave the boot partition's mount point out, so make the one its own fstab names.
grep -v '^#' "$ROOT/etc/fstab"
ls -ld "$ROOT"/boot "$ROOT"/boot/* || true
grep -Eq '[[:space:]]/boot/firmware[[:space:]]' "$ROOT/etc/fstab" || { echo "::error::The image does not mount its boot partition at /boot/firmware."; exit 1; }
mkdir -p "$ROOT/boot/firmware"
mount "${LOOP}p1" "$ROOT/boot/firmware"
for d in dev proc sys; do mount --rbind "/$d" "$ROOT/$d"; mount --make-rslave "$ROOT/$d"; done

echo "==> Installing"
mv "$ROOT/etc/resolv.conf" "$WORK/resolv.conf"
cp /etc/resolv.conf "$ROOT/etc/resolv.conf"
printf '#!/bin/sh\nexit 101\n' > "$ROOT/usr/sbin/policy-rc.d"
chmod 755 "$ROOT/usr/sbin/policy-rc.d"
chroot "$ROOT" apt-get update -q
# avahi-daemon answers to <name>.local, which is how the deploy app looks for the Pi.
chroot "$ROOT" env DEBIAN_FRONTEND=noninteractive apt-get install -y -q git openssh-client ca-certificates avahi-daemon openjdk-25-jre-headless
tar -C "$WORK/payload" -cf - . | tar -C "$ROOT" --no-overwrite-dir -xf -
cp "$HERE/material-radicle.service" "$ROOT/etc/systemd/system/material-radicle.service"
cp "$HERE/issue" "$ROOT/etc/issue"
chroot "$ROOT" useradd --system --home /var/lib/radicle --create-home --shell /usr/sbin/nologin radicle
(cd "$ROOT/usr/local/bin" && chmod 0755 rad radicle-node git-remote-rad radicle-httpd node cib cibtool radicle-native-ci rad-job)
chroot "$ROOT" systemctl enable material-radicle.service avahi-daemon.service

# The stock image makes a login user with a well known first password. This one makes no login
# user at all. The deploy app replaces both files with the chosen name and network.
printf '#cloud-config\nhostname: material-radicle\nmanage_etc_hosts: true\nusers: []\nssh_pwauth: false\n' > "$ROOT/boot/firmware/user-data"
printf 'version: 2\nethernets:\n  eth0:\n    dhcp4: true\n    optional: true\n' > "$ROOT/boot/firmware/network-config"

chroot "$ROOT" apt-get clean
rm "$ROOT/usr/sbin/policy-rc.d" "$ROOT/etc/resolv.conf"
mv "$WORK/resolv.conf" "$ROOT/etc/resolv.conf"
fstrim "$ROOT" || true
# Another process may still hold these mounts, and then taking them down here writes nothing out.
# Without this the files keep their names and lose their contents.
sync -f "$ROOT/boot/firmware"
sync -f "$ROOT"
umount -R "$ROOT"
losetup -d "$LOOP"
LOOP=
sync

echo "==> Reading the finished disk back"
cp --sparse=always "$WORK/disk.img" "$WORK/readback.img"
LOOP=$(losetup -Pf --show "$WORK/readback.img")
mount "${LOOP}p2" "$ROOT"
mount "${LOOP}p1" "$ROOT/boot/firmware"
cmp "$HERE/material-radicle.service" "$ROOT/etc/systemd/system/material-radicle.service"
for f in opt/material-radicle/entrypoint.sh opt/material-radicle/server/src/server.mjs usr/local/bin/node usr/local/bin/rad usr/local/bin/radicle-node usr/local/bin/radicle-httpd boot/firmware/user-data boot/firmware/network-config; do
  [ -s "$ROOT/$f" ] || { echo "::error::$f is missing or empty on the finished disk."; exit 1; }
done
(cd "$WORK/payload" && find . -type f -print0 | sort -z | xargs -0 sha256sum) > "$WORK/payload.sha256"
(cd "$ROOT" && sha256sum --quiet -c "$WORK/payload.sha256")
echo "Every file of the app is on the disk as it was built."
umount -R "$ROOT"
losetup -d "$LOOP"
LOOP=
rm "$WORK/readback.img"

echo "==> Writing the outputs"
cp --sparse=always "$WORK/disk.img" "$OUT/check.img"
zstd -q -T0 -19 "$WORK/disk.img" -o "$OUT/material-radicle-appliance-arm64.img.zst"
cd "$OUT"
f=material-radicle-appliance-arm64.img.zst
if [ "$(stat -c %s "$f")" -gt 2000000000 ]; then split -b 1900M -d -a 2 "$f" "$f.part-"; rm "$f"; fi
sha256sum material-radicle-appliance-arm64.* > APPLIANCE-SHA256SUMS.txt
cat APPLIANCE-SHA256SUMS.txt
