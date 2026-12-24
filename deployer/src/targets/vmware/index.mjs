// The appliance in VMware Workstation or Player, driven with vmrun and a .vmx file.
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { L } from '../../core/text.mjs';
import { StepError, sleep } from '../../core/errors.mjs';
import { vmTarget, forwardedPorts, hexMac, CONSOLE, SEED, DATA_DISK } from '../../appliance/vm.mjs';
import { leaseAddress, arpAddress } from '../../appliance/address.mjs';

const NAT_NETWORK = 'vmnet8';

export const vmxPath = (record) => join(record.folder, `${record.name}.vmx`);

function find(ctx) {
  const roots = [ctx.env['ProgramFiles(x86)'], ctx.env.ProgramFiles].filter(Boolean);
  for (const [folder, type, label] of [['VMware Workstation', 'ws', 'VMware Workstation'], ['VMware Player', 'player', 'VMware Player']]) {
    for (const root of roots) {
      const path = join(root, 'VMware', folder, 'vmrun.exe');
      if (existsSync(path)) return { path, type, label };
    }
  }
}

const vmrun = (ctx, tool, args, options) => ctx.run(tool.path, ['-T', tool.type, ...args], options);

export function vmxText(record) {
  const quote = (value) => {
    if (/["\r\n]/.test(String(value))) throw new StepError(L('A value cannot be written to the machine settings.', '有個值寫唔入虛擬機設定。'));
    return `"${value}"`;
  };
  const settings = {
    '.encoding': 'UTF-8', 'config.version': '8', 'virtualHW.version': '19',
    displayName: record.name, guestOS: 'ubuntu-64', memsize: record.memory, numvcpus: record.cpus,
    'pciBridge0.present': 'TRUE', 'pciBridge4.present': 'TRUE', 'pciBridge4.virtualDev': 'pcieRootPort', 'pciBridge4.functions': '8',
    'sata0.present': 'TRUE',
    'sata0:0.present': 'TRUE', 'sata0:0.fileName': record.system,
    'sata0:1.present': 'TRUE', 'sata0:1.fileName': DATA_DISK,
    'sata0:2.present': 'TRUE', 'sata0:2.deviceType': 'cdrom-image', 'sata0:2.fileName': SEED, 'sata0:2.startConnected': 'TRUE',
    'ethernet0.present': 'TRUE', 'ethernet0.virtualDev': 'e1000', 'ethernet0.connectionType': record.network,
    'ethernet0.addressType': 'static', 'ethernet0.address': record.mac, 'ethernet0.startConnected': 'TRUE',
    'serial0.present': 'TRUE', 'serial0.fileType': 'file', 'serial0.fileName': CONSOLE, 'serial0.tryNoRxLoss': 'FALSE',
    'floppy0.present': 'FALSE', 'uuid.action': 'keep', 'msg.autoAnswer': 'TRUE',
  };
  return Object.entries(settings).map(([key, value]) => `${key} = ${quote(value)}\n`).join('');
}

const same = (a, b) => resolve(a).toLowerCase() === resolve(b).toLowerCase();

async function running(ctx, tool, record) {
  const out = await vmrun(ctx, tool, ['list'], { quiet: true });
  return out.stdout.split(/\r?\n/).some((line) => line.trim() && same(line.trim(), vmxPath(record)));
}

async function guestIps(ctx, tool, record) {
  const found = [];
  const tools = await vmrun(ctx, tool, ['getGuestIPAddress', vmxPath(record)], { allowFail: true, quiet: true, timeout: 15_000 }).catch((error) => {
    if (ctx.signal?.aborted) throw error;
  });
  const reported = tools?.code === 0 ? tools.stdout.trim() : '';
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(reported)) found.push(reported);
  const leases = join(ctx.env.ProgramData ?? 'C:\\ProgramData', 'VMware', 'vmnetdhcp.leases');
  const leased = leaseAddress(await readFile(leases, 'utf8').catch(() => ''), record.mac);
  if (leased) found.push(leased);
  // Only one more place to look, so a missing or slow arp is not a failure.
  const arp = await ctx.run('arp', ['-a'], { allowFail: true, quiet: true, timeout: 15_000 }).catch((error) => {
    if (ctx.signal?.aborted) throw error;
  });
  const seen = arpAddress(arp?.stdout ?? '', record.mac);
  if (seen) found.push(seen);
  return [...new Set(found)];
}

const forwarding = [{ name: 'network', equals: 'nat' }, { name: 'shareForward', equals: true }];
const forwardArgs = (record) => [['tcp', record.webPort], ['tcp', record.peerPort]].filter(([, port]) => port);

export const driver = {
  id: 'vmware',
  name: 'VMware Workstation',
  link: 'https://www.vmware.com/products/desktop-hypervisor/workstation-and-fusion',
  find,
  async version(ctx, tool) {
    const out = await ctx.run(tool.path, [], { allowFail: true, quiet: true, timeout: 20_000 });
    const found = out.stdout.match(/vmrun version ([\d.]+)/i)?.[1];
    return found && `vmrun ${found}`;
  },
  // Which adapter a bridged machine uses is set in VMware's Virtual Network Editor, not per machine.
  fields: () => [
    { name: 'shareForward', type: 'checkbox', label: L('Also forward a port so other devices can reach it (changes VMware\'s shared NAT settings and may be refused without administrator rights)', '同時轉發連接埠俾其他裝置（會改 VMware 共用嘅 NAT 設定，冇管理員權限可能會被拒絕）'), showIf: { name: 'network', equals: 'nat' } },
    { name: 'webPort', type: 'port', label: L('Forwarded web port', '轉發嘅網頁連接埠'), default: 8080, showIf: forwarding },
    { name: 'peerPort', type: 'port', label: L('Forwarded peer port', '轉發嘅節點連接埠'), default: 8776, showIf: forwarding },
  ],
  async check(ctx, tool, values) {
    if (values.network !== 'nat' || !values.shareForward) return;
    for (const port of [values.webPort, values.peerPort]) {
      if ((await ctx.ports.free(port, { taken: forwardedPorts(ctx) })) !== port) throw new StepError(L(`Port ${port} is already in use.`, `連接埠 ${port} 已被佔用。`));
    }
  },
  // VMware only allows static addresses from 00:50:56:00:00:00 to 00:50:56:3F:FF:FF.
  mac: () => hexMac([0x00, 0x50, 0x56], 3, 0x3f),
  create: (ctx, tool, record) => writeFile(vmxPath(record), vmxText(record)),
  async start(ctx, tool, record) {
    await vmrun(ctx, tool, ['start', vmxPath(record), 'nogui'], {
      timeout: 180_000,
      recovery: [L('Open VMware Workstation once to finish any first-run questions, then try again.', '開一次 VMware Workstation 答完首次使用嘅問題，再試一次。')],
    });
  },
  async powerOff(ctx, tool, record, { hard }) {
    const out = await vmrun(ctx, tool, ['stop', vmxPath(record), hard ? 'hard' : 'soft'], { allowFail: true, timeout: 120_000 }).catch((error) => {
      if (ctx.signal?.aborted) throw error;
      return { code: 1 };
    });
    for (let i = 0; i < 30; i++) {
      if (!(await running(ctx, tool, record))) return true;
      if (out.code !== 0) break;
      await sleep(ctx.env.MRD_POLL_MS ? 1 : 1000, ctx.signal);
    }
    return false;
  },
  running,
  async setSystemDisk(ctx, tool, record, file) {
    const text = await readFile(vmxPath(record), 'utf8');
    const next = text.replace(/^(sata0:0\.fileName\s*=\s*)"[^"\r\n]*"/im, (_, key) => `${key}"${file}"`);
    if (next === text && !text.includes(`"${file}"`)) throw new StepError(L('The machine settings have no system disk line to change.', '虛擬機設定入面搵唔到系統磁碟嗰行。'));
    await writeFile(vmxPath(record), next);
  },
  unregister: async () => {},
  guestIps,
  // Only when asked for: a NAT port forward, so other devices can reach a NAT machine.
  async publish(ctx, tool, record, url) {
    if (record.network !== 'nat' || !record.shareForward) return;
    const guest = new URL(url).hostname;
    const failed = [];
    for (const [protocol, port] of forwardArgs(record)) {
      const inside = port === record.webPort ? '8080' : '8776';
      const out = await vmrun(ctx, tool, ['setPortForwarding', NAT_NETWORK, protocol, String(port), guest, inside, `material-radicle ${record.name}`], { allowFail: true });
      if (out.code !== 0) failed.push(port);
    }
    if (failed.length) {
      return { note: L(`VMware refused to forward port ${failed.join(' and ')}, so only this computer can open it. Add the forward in VMware's Virtual Network Editor if you need it.`, `VMware 拒絕轉發連接埠 ${failed.join('、')}，所以只有呢部電腦開到。如有需要，可喺 VMware 虛擬網絡編輯器加轉發。`), record: { published: failed.length < forwardArgs(record).length } };
    }
    return { note: L(`Other devices can use port ${record.webPort} of this computer. That was not checked from another device.`, `其他裝置可以用呢部電腦嘅 ${record.webPort} 連接埠；未有喺另一部裝置驗證。`), record: { published: true } };
  },
  async unpublish(ctx, tool, record) {
    if (!record.published) return;
    for (const [protocol, port] of forwardArgs(record)) await vmrun(ctx, tool, ['deletePortForwarding', NAT_NETWORK, protocol, String(port)], { allowFail: true });
  },
};

export const { id, title, summary, detect, fields, plan, deploy, actions, removal, calls } = vmTarget(driver, {
  title: L('VMware virtual machine', 'VMware 虛擬機'),
  summary: L('Run the appliance in VMware Workstation or Player on this computer.', '喺呢部電腦嘅 VMware Workstation 或 Player 執行裝置映像。'),
});
