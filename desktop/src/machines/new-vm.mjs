// A new Windows test machine for VMware Workstation: checked media, an answer file, an empty disk
// and the machine file. The machine is made and left off.
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { answerFile } from './answer.mjs';
import { isoImage } from './iso.mjs';
import { checksum, media, microsoftAddress } from './media.mjs';
import { problem } from './problem.mjs';

export const SYSTEMS = { win11: 'windows11-64', server2025: 'windows2022srvnext-64' };
const whole = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;

export function settingsFile({ name, system, cores, memoryGb, installIso }) {
  return Object.entries({
    '.encoding': 'UTF-8', 'config.version': '8', 'virtualHW.version': '19', displayName: name, guestOS: SYSTEMS[system],
    firmware: 'efi', numvcpus: cores, memsize: memoryGb * 1024,
    'pciBridge0.present': 'TRUE', 'pciBridge4.present': 'TRUE', 'pciBridge4.virtualDev': 'pcieRootPort', 'pciBridge4.functions': '8',
    'nvme0.present': 'TRUE', 'nvme0:0.present': 'TRUE', 'nvme0:0.fileName': 'disk.vmdk',
    'sata0.present': 'TRUE',
    'sata0:0.present': 'TRUE', 'sata0:0.deviceType': 'cdrom-image', 'sata0:0.fileName': installIso,
    'sata0:1.present': 'TRUE', 'sata0:1.deviceType': 'cdrom-image', 'sata0:1.fileName': 'answers.iso',
    'ethernet0.present': 'TRUE', 'ethernet0.connectionType': 'nat', 'ethernet0.virtualDev': 'e1000e', 'ethernet0.addressType': 'generated',
    'usb.present': 'TRUE', 'usb_xhci.present': 'TRUE',
  }).map(([k, v]) => `${k} = "${v}"`).join('\r\n') + '\r\n';
}

export async function createMachine({ run, vmrun, documents, fetcher }, request) {
  const { name, system, account, cores, memoryGb, diskGb, link, path, sha256 } = request;
  const tool = vmrun();
  if (!tool) throw problem('VMware Workstation is not installed on this computer.', '呢部機冇裝 VMware Workstation。');
  const disks = join(dirname(tool), 'vmware-vdiskmanager.exe');
  if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$/.test(name) || /\s$/.test(name)) throw problem('For the name use English letters, numbers, spaces and dashes, up to 40.', '部機個名用英文字母、數字、空格同橫線，最多 40 個。');
  if (!Object.hasOwn(SYSTEMS, system)) throw problem('Choose a system.', '揀一個系統。');
  if (system === 'win11' && (typeof account !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,19}$/.test(account) || /^(administrator|guest|system)$/i.test(account)))
    throw problem('For the account use letters and numbers, up to 20, and not Administrator or Guest.', '帳戶名用字母同數字，最多 20 個，唔好用 Administrator 或者 Guest。');
  if (!whole(cores, 2, 16) || !whole(memoryGb, 4, 64) || !whole(diskGb, 64, 2000)) throw problem('Use 2 to 16 cores, 4 to 64 GB of memory and 64 to 2000 GB of disk.', '核心 2 至 16，記憶體 4 至 64 GB，磁碟 64 至 2000 GB。');
  checksum(sha256);
  if (!path) microsoftAddress(link);

  const root = join(documents, 'Virtual Machines');
  const home = join(root, name);
  const taken = () => problem('A machine folder with that name is already there.', '已經有個同名嘅虛擬機資料夾。');
  if (existsSync(home)) throw taken();
  const installIso = await media({ fetcher, folder: join(root, 'Media'), link, path, sha256 });

  await mkdir(root, { recursive: true });
  try { await mkdir(home); } catch (e) { throw e.code === 'EEXIST' ? taken() : e; }
  try {
    const computer = name.replace(/[^A-Za-z0-9-]/g, '-').slice(0, 15).replace(/-+$/, '');
    const answers = answerFile({ system, account, computer: /^\d+$/.test(computer) ? `vm-${computer}`.slice(0, 15) : computer });
    await writeFile(join(home, 'answers.iso'), isoImage('ANSWERS', [{ name: 'autounattend.xml', data: Buffer.from(answers, 'utf8') }]));
    const made = await run(disks, ['-c', '-s', `${diskGb}GB`, '-a', 'lsilogic', '-t', '0', join(home, 'disk.vmdk')], { timeoutMs: 10 * 60_000 });
    if (!made.ok) throw problem('VMware could not make the virtual disk.', 'VMware 整唔到個虛擬磁碟。');
    const vmx = join(home, `${name}.vmx`);
    await writeFile(vmx, settingsFile({ name, system, cores, memoryGb, installIso }), { flag: 'wx' });
    return { path: vmx, media: installIso };
  } catch (e) {
    // The folder was made by this call, so all of it is ours to remove.
    await rm(home, { recursive: true, force: true });
    throw e;
  }
}
