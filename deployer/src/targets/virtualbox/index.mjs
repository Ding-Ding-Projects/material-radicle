// The appliance in VirtualBox, driven with VBoxManage. VirtualBox attaches the VMDK disks directly.
import { existsSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { L } from '../../core/text.mjs';
import { StepError, sleep } from '../../core/errors.mjs';
import { vmTarget, forwardedPorts, hexMac, CONSOLE, SEED, DATA_DISK } from '../../appliance/vm.mjs';

function find(ctx) {
  const roots = [ctx.env.VBOX_MSI_INSTALL_PATH, ctx.env.VBOX_INSTALL_PATH, ctx.env.ProgramFiles && join(ctx.env.ProgramFiles, 'Oracle', 'VirtualBox')].filter(Boolean);
  for (const root of roots) {
    const path = join(root, 'VBoxManage.exe');
    if (existsSync(path)) return { path, label: 'VirtualBox' };
  }
}

const vbox = (ctx, tool, args, options) => ctx.run(tool.path, args, options);

// "VBoxManage list bridgedifs" prints blocks that start with "Name: ...".
export const parseAdapters = (text) => [...text.matchAll(/^Name:\s+(.+?)\s*$/gm)].map((m) => m[1]);

async function adapters(ctx, tool) {
  if (!tool) return [];
  const out = await vbox(ctx, tool, ['list', 'bridgedifs'], { allowFail: true, quiet: true, timeout: 20_000 });
  return parseAdapters(out.stdout);
}

async function info(ctx, tool, record) {
  const out = await vbox(ctx, tool, ['showvminfo', record.name, '--machinereadable'], { allowFail: true, quiet: true });
  if (out.code !== 0) return null;
  return Object.fromEntries(out.stdout.split(/\r?\n/).map((l) => l.match(/^"?([^"=]+)"?="?(.*?)"?$/)).filter(Boolean).map((m) => [m[1], m[2]]));
}

// A machine of the same name can belong to someone else, so only one whose settings file sits in
// this instance's folder is ever stopped or unregistered.
async function ownInfo(ctx, tool, record) {
  const found = await info(ctx, tool, record);
  const file = found?.CfgFile?.replaceAll('\\\\', '\\');
  return file && resolve(dirname(file)).toLowerCase() === resolve(record.folder).toLowerCase() ? found : null;
}

const running = async (ctx, tool, record) => ['running', 'starting', 'paused', 'stopping'].includes((await ownInfo(ctx, tool, record))?.VMState);

const attach = (ctx, tool, record, port, type, file) => vbox(ctx, tool, ['storageattach', record.name, '--storagectl', 'SATA', '--port', String(port), '--device', '0', '--type', type, '--medium', file === 'none' ? file : join(record.folder, file)]);

export function networkArgs(record) {
  if (record.network === 'bridged') return ['--nic1', 'bridged', '--bridgeadapter1', record.adapter];
  const host = record.shareForward ? '' : '127.0.0.1';
  return ['--nic1', 'nat', '--natpf1', `web,tcp,${host},${record.webPort},,8080`, '--natpf1', `peer,tcp,${host},${record.peerPort},,8776`];
}

export const driver = {
  id: 'virtualbox',
  name: 'VirtualBox',
  link: 'https://www.virtualbox.org/wiki/Downloads',
  forwards: true,
  find,
  async version(ctx, tool) {
    const out = await vbox(ctx, tool, ['--version'], { allowFail: true, quiet: true, timeout: 20_000 });
    return out.stdout.trim() || undefined;
  },
  async fields(ctx, tool) {
    const names = await adapters(ctx, tool);
    const nat = { name: 'network', equals: 'nat' };
    return [
      { name: 'adapter', type: 'select', label: L('Network adapter', '網絡卡'), default: names[0] ?? '', options: names.map((value) => ({ value, label: value })), showIf: { name: 'network', equals: 'bridged' } },
      { name: 'shareForward', type: 'checkbox', label: L('Also let other devices use the forwarded ports', '同時容許其他裝置用轉發連接埠'), showIf: nat },
      { name: 'webPort', type: 'port', label: L('Web port on this computer', '呢部電腦嘅網頁連接埠'), default: 8080, showIf: nat },
      { name: 'peerPort', type: 'port', label: L('Peer port on this computer', '呢部電腦嘅節點連接埠'), default: 8776, showIf: nat },
    ];
  },
  async check(ctx, tool, values) {
    if (await info(ctx, tool, values)) throw new StepError(L(`VirtualBox already has a machine called ${values.name}. Choose another name.`, `VirtualBox 已經有部機叫 ${values.name}，請揀另一個名。`));
    if (values.network === 'bridged' && !values.adapter) throw new StepError(L('VirtualBox found no network adapter to bridge. Choose "This computer only".', 'VirtualBox 搵唔到可橋接嘅網絡卡，請揀「只限呢部電腦」。'));
    if (values.network === 'nat') {
      for (const port of [values.webPort, values.peerPort]) {
        if ((await ctx.ports.free(port, { taken: forwardedPorts(ctx) })) !== port) throw new StepError(L(`Port ${port} is already in use.`, `連接埠 ${port} 已被佔用。`));
      }
    }
  },
  mac: () => hexMac([0x08, 0x00, 0x27], 3),
  async create(ctx, tool, record) {
    await vbox(ctx, tool, ['createvm', '--name', record.name, '--ostype', 'Ubuntu_64', '--basefolder', dirname(record.folder), '--register']);
    if (basename(record.folder) !== record.name) throw new StepError(L('The machine folder must carry the machine name.', '虛擬機資料夾要用機名。'));
    await vbox(ctx, tool, ['modifyvm', record.name, '--memory', String(record.memory), '--cpus', String(record.cpus), '--ioapic', 'on', '--graphicscontroller', 'vmsvga', '--boot1', 'disk',
      ...networkArgs(record), '--nictype1', '82540EM', '--macaddress1', record.mac.replaceAll(':', ''), '--uart1', '0x3F8', '4', '--uartmode1', 'file', join(record.folder, CONSOLE)]);
    await vbox(ctx, tool, ['storagectl', record.name, '--name', 'SATA', '--add', 'sata', '--controller', 'IntelAhci', '--portcount', '3']);
    await attach(ctx, tool, record, 0, 'hdd', record.system);
    await attach(ctx, tool, record, 1, 'hdd', DATA_DISK);
    await attach(ctx, tool, record, 2, 'dvddrive', SEED);
  },
  async start(ctx, tool, record) {
    await vbox(ctx, tool, ['startvm', record.name, '--type', 'headless'], { timeout: 180_000 });
  },
  async powerOff(ctx, tool, record, { hard }) {
    const out = await vbox(ctx, tool, ['controlvm', record.name, hard ? 'poweroff' : 'acpipowerbutton'], { allowFail: true });
    const rounds = out.code === 0 ? 120 : 1;
    for (let i = 0; i < rounds; i++) {
      if (!(await running(ctx, tool, record))) return true;
      await sleep(ctx.env.MRD_POLL_MS ? 1 : 1000, ctx.signal);
    }
    return false;
  },
  running,
  // The old disk is also dropped from VirtualBox's media list, without deleting the file.
  async setSystemDisk(ctx, tool, record, file) {
    const before = (await ownInfo(ctx, tool, record))?.['SATA-0-0'];
    await attach(ctx, tool, record, 0, 'hdd', 'none');
    if (before && before !== 'none') await vbox(ctx, tool, ['closemedium', 'disk', before], { allowFail: true });
    await attach(ctx, tool, record, 0, 'hdd', file);
  },
  // Disks are detached first, so unregistering can never delete a file the user wants kept.
  async unregister(ctx, tool, record) {
    if (!(await ownInfo(ctx, tool, record))) return;
    for (const port of [0, 1, 2]) await vbox(ctx, tool, ['storageattach', record.name, '--storagectl', 'SATA', '--port', String(port), '--device', '0', '--medium', 'none'], { allowFail: true });
    for (const file of [record.system, DATA_DISK]) await vbox(ctx, tool, ['closemedium', 'disk', join(record.folder, file)], { allowFail: true });
    await vbox(ctx, tool, ['closemedium', 'dvd', join(record.folder, SEED)], { allowFail: true });
    await vbox(ctx, tool, ['unregistervm', record.name]);
  },
  // Without guest additions VirtualBox cannot tell the address; the console line does that.
  guestIps: async () => [],
};

export const { id, title, summary, detect, fields, plan, deploy, actions, removal, calls } = vmTarget(driver, {
  title: L('VirtualBox virtual machine', 'VirtualBox 虛擬機'),
  summary: L('Run the appliance in VirtualBox on this computer.', '喺呢部電腦嘅 VirtualBox 執行裝置映像。'),
});
