// The first-boot settings the app gives a virtual machine through a NoCloud seed disk:
// keep all data on a second disk (so an update can replace the system disk), and report the
// machine's address and the data disk state on the serial console.
import { isoImage } from './iso.mjs';

export const DATA_LABEL = 'mrdata';

// Only a disk with no partitions and no filesystem is ever formatted, inside this new machine.
const BOOT = [
  'say() { echo "$1" > /dev/ttyS0 2>/dev/null || true; }',
  `if ! blkid -L ${DATA_LABEL} >/dev/null 2>&1; then`,
  '  for d in /dev/sd? /dev/vd? /dev/nvme?n?; do',
  '    [ -b "$d" ] || continue',
  '    [ "$(lsblk -nro NAME "$d" | wc -l)" = 1 ] || continue',
  '    blkid "$d" >/dev/null 2>&1 && continue',
  `    mkfs.ext4 -q -L ${DATA_LABEL} "$d" && break`,
  '  done',
  'fi',
  'mkdir -p /var/lib/radicle',
  `mountpoint -q /var/lib/radicle || mount -L ${DATA_LABEL} /var/lib/radicle`,
  'if mountpoint -q /var/lib/radicle; then',
  '  chown radicle:radicle /var/lib/radicle',
  '  say "MRD-DATA mounted"',
  'else',
  '  systemctl mask --runtime material-radicle.service',
  '  say "MRD-DATA failed"',
  'fi',
  "systemd-run --no-block --collect --unit=mrd-address sh -c 'p=; n=0; while :; do a=$(hostname -I); n=$((n+1)); if [ -n \"$a\" ] && { [ \"$a\" != \"$p\" ] || [ $n -ge 120 ]; }; then echo \"MRD-ADDRESS $a\" > /dev/ttyS0; p=$a; n=0; fi; sleep 5; done'",
];

export function userData() {
  return ['#cloud-config', 'bootcmd:', '  - |', ...BOOT.map((line) => `    ${line}`), ''].join('\n');
}

export const metaData = (instanceId, hostname) => `instance-id: ${instanceId}\nlocal-hostname: ${hostname}\n`;

export const seedImage = (instanceId, hostname) => isoImage('CIDATA', { 'meta-data': metaData(instanceId, hostname), 'user-data': userData() });
