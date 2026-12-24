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
qemu-system-aarch64 -machine virt -cpu max,pauth-impdef=on -smp 4 -m 2048 -display none -daemonize \
  -pidfile "$WORK/q.pid" -serial file:"$WORK/console.log" \
  -kernel "$WORK/vmlinuz" -initrd "$WORK/initrd" -append 'root=LABEL=writable rootwait net.ifnames=0 console=ttyAMA0' \
  -drive file="$IMG",format=raw,if=virtio -nic user,model=virtio-net-pci,hostfwd=tcp:127.0.0.1:18080-:8080

i=0
# At most about 35 minutes, so the console is printed before the step itself is stopped.
while [ "$i" -lt 70 ]; do
  if [ $((i % 10)) -eq 9 ]; then echo "--- console after about $((i / 2)) min"; tail -5 "$WORK/console.log"; fi
  if curl -fsS --max-time 10 2>/dev/null http://127.0.0.1:18080/api/v1/node -o "$WORK/node.json" && grep -q '"state":"running"' "$WORK/node.json"; then
    echo "Answered after about $((i / 2)) min:"; cat "$WORK/node.json"; echo; exit 0
  fi
  i=$((i + 1)); sleep 20
done
echo "::error::The appliance did not answer within about 35 minutes."
tail -150 "$WORK/console.log"
exit 1
