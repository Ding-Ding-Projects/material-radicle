#!/bin/sh
# Boots a copy of the Raspberry Pi appliance in QEMU and waits for the Radicle node to answer.
#   sudo appliance/boot-arm64.sh <check.img>       (the copy is changed; never publish it)
#
# What this proves: the published root filesystem boots, cloud-init reads the boot partition, and the
# service starts and answers on the network. What it does not prove: the Raspberry Pi firmware, the
# Raspberry Pi kernel or any real hardware, because QEMU's generic machine needs a generic kernel.
set -eu
IMG=${1:?copy of the image}
WORK=$(mktemp -d)
ROOT=$WORK/root
LOOP=
cleanup() {
  if [ -f "$WORK/q.pid" ]; then kill "$(cat "$WORK/q.pid")" 2>/dev/null || true; fi
  if mountpoint -q "$ROOT"; then umount -R "$ROOT" || true; fi
  if [ -n "$LOOP" ]; then losetup -d "$LOOP" || true; fi
  rm -rf --one-file-system "$WORK"
}
trap cleanup EXIT
mkdir -p "$ROOT"

LOOP=$(losetup -Pf --show "$IMG")
mount "${LOOP}p2" "$ROOT"
mkdir -p "$ROOT/boot/firmware"
mount "${LOOP}p1" "$ROOT/boot/firmware"
for d in dev proc sys; do mount --rbind "/$d" "$ROOT/$d"; mount --make-rslave "$ROOT/$d"; done
mv "$ROOT/etc/resolv.conf" "$WORK/resolv.conf"
cp /etc/resolv.conf "$ROOT/etc/resolv.conf"
chroot "$ROOT" apt-get update -q
chroot "$ROOT" env DEBIAN_FRONTEND=noninteractive FK_MACHINE=none apt-get install -y -q linux-image-generic
cp "$(ls "$ROOT"/boot/vmlinuz-*-generic | tail -1)" "$WORK/vmlinuz"
cp "$(ls "$ROOT"/boot/initrd.img-*-generic | tail -1)" "$WORK/initrd"
rm "$ROOT/etc/resolv.conf"
mv "$WORK/resolv.conf" "$ROOT/etc/resolv.conf"
umount -R "$ROOT"
losetup -d "$LOOP"
LOOP=

# net.ifnames=0 gives QEMU's network card the same name, eth0, that a Raspberry Pi has.
# earlycon makes the kernel speak from its first moment, so a silent start is a finding of its own.
start() {
  : > "$WORK/console.log"
  # shellcheck disable=SC2086
  qemu-system-aarch64 -machine virt -smp 4 -m 2048 -display none -daemonize $1 \
    -pidfile "$WORK/q.pid" -serial file:"$WORK/console.log" -kernel "$WORK/vmlinuz" -initrd "$WORK/initrd" \
    -append 'root=LABEL=writable rootwait net.ifnames=0 earlycon=pl011,0x09000000 console=ttyAMA0' \
    -drive file="$IMG",format=raw,if=virtio -nic user,model=virtio-net-pci,hostfwd=tcp:127.0.0.1:18080-:8080
}
# A processor QEMU has emulated for years, started by firmware as a real machine is, then the same
# without firmware. The next way is tried only when the kernel never said a word.
FIRMWARE=/usr/share/qemu-efi-aarch64/QEMU_EFI.fd
speaking=
head -c 64 "$WORK/vmlinuz" | od -A x -t x1z | head -4
for way in "-cpu neoverse-n1 -bios $FIRMWARE" "-cpu neoverse-n1" "-cpu cortex-a72"; do
  echo "==> Starting with: $way"
  start "$way"
  n=0
  while [ "$n" -lt 18 ]; do
    if grep -aqE 'Booting Linux|Linux version' "$WORK/console.log"; then speaking=yes; break; fi
    n=$((n + 1)); sleep 10
  done
  [ -n "$speaking" ] && break
  echo "--- The kernel said nothing in three minutes. The console held:"; tail -c 3000 "$WORK/console.log"; echo
  kill "$(cat "$WORK/q.pid")" 2>/dev/null || true
  sleep 3
done
[ -n "$speaking" ] || { echo "::error::The kernel never started in any of the three ways."; exit 1; }

i=0
# At most about 25 minutes more, so the console is printed before the step itself is stopped.
while [ "$i" -lt 75 ]; do
  if [ $((i % 9)) -eq 8 ]; then echo "--- console after about $(((i + 1) / 3)) min"; tail -n 6 "$WORK/console.log" | cut -c1-200; fi
  if curl -fsS --max-time 10 2>/dev/null http://127.0.0.1:18080/api/v1/node -o "$WORK/node.json" && grep -q '"state":"running"' "$WORK/node.json"; then
    echo "Answered after about $((i / 3)) min:"; cat "$WORK/node.json"; echo; exit 0
  fi
  i=$((i + 1)); sleep 15
done
echo "::error::The kernel started, but the appliance did not answer."
tail -n 60 "$WORK/console.log" | cut -c1-240
# The console leaves out why a service did not start; the appliance's own journal does not.
kill "$(cat "$WORK/q.pid")" 2>/dev/null || true
sleep 5
LOOP=$(losetup -Pf --show "$IMG")
mount "${LOOP}p2" "$ROOT"
echo "--- how the service is set to start"
ls -l "$ROOT/etc/systemd/system/multi-user.target.wants" "$ROOT/etc/systemd/system/material-radicle.service" || true
echo "--- its journal"
journalctl -D "$ROOT/var/log/journal" --no-pager -u material-radicle.service | tail -n 120 | cut -c1-240 || true
echo "--- what systemd said about it, about order and about the boot"
journalctl -D "$ROOT/var/log/journal" --no-pager _PID=1 | grep -iE 'radicle|cycle|dependency|multi-user|network-online|timed out|Startup finished|preset' | tail -n 60 | cut -c1-240 || true
tail -n 40 "$ROOT/var/lib/radicle/.radicle/node/node.log" 2>/dev/null || echo "The node never wrote a log."
exit 1
