// The requests the Machine tools page can make. They always act on this computer, never on a host.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { release, version } from 'node:os';
import { run as runProgram } from './run.mjs';
import { attached, createVhd, inspect, listFolder, setAttached } from './disks.mjs';
import { compact, convert, createFixed, resize } from './disk-change.mjs';
import { pack, preview } from './pack.mjs';
import { build as buildSetup, preview as previewSetup } from './installer.mjs';
import { createMachine } from './new-vm.mjs';
import { createVms, findVmrun, machineFiles } from './vms.mjs';

export function createMachines({ run = runProgram, platform = process.platform, env = process.env, appData, documents, vmrun = () => findVmrun(env), fetcher = globalThis.fetch, files = () => machineFiles({ appData, documents }) }) {
  const vms = createVms({ run, vmrun, files });

  async function check() {
    if (platform !== 'win32') return { supported: false };
    const box = join(env.ProgramFiles || 'C:\\Program Files', 'Oracle', 'VirtualBox', 'VBoxManage.exe');
    const docker = await run('docker', ['info', '--format', '{{.ServerVersion}}'], { timeoutMs: 15_000 });
    const client = docker.ok ? docker : await run('docker', ['--version'], { timeoutMs: 15_000 });
    return {
      supported: true,
      windows: `${version()} (${release()})`,
      vmware: !!vmrun(),
      virtualbox: existsSync(box),
      docker: docker.ok && docker.output.trim() ? 'running' : client.ok ? 'stopped' : 'missing',
    };
  }

  const actions = {
    check,
    'disk-inspect': ({ path }) => inspect(path),
    'disk-list': ({ folder }) => listFolder(folder),
    'disk-create': ({ folder, name, gigabytes, fixed }) => (fixed ? createFixed(run, folder, name, gigabytes) : createVhd(folder, name, gigabytes)),
    'disk-resize': ({ path, name, gigabytes }) => resize(run, path, name, gigabytes),
    'disk-convert': ({ path, name, format, fixed }) => convert(run, path, name, format, !!fixed),
    'disk-compact': ({ path, name }) => compact(run, path, name),
    'disk-state': async ({ path }) => ({ attached: await attached(run, path) }),
    'disk-attach': ({ path }) => setAttached(run, path, true),
    'disk-detach': ({ path }) => setAttached(run, path, false),
    'pack-preview': ({ folder, kind }) => preview(folder, kind),
    'pack-make': ({ folder, kind }) => pack(run, env, folder, kind),
    'setup-preview': ({ folder }) => previewSetup(folder),
    'setup-build': (request) => buildSetup(run, env, request),
    'vm-list': () => vms.list(),
    'vm-create': (request) => createMachine({ run, vmrun, documents, fetcher }, request),
    'vm-open': ({ path }) => vms.open(path),
    'vm-start': ({ path }) => vms.start(path),
    'vm-stop': ({ path }) => vms.stop(path),
    'vm-snapshots': ({ path }) => vms.snapshots(path),
    'vm-snapshot': ({ path, name }) => vms.snapshot(path, name),
    'vm-restore': ({ path, name }) => vms.restore(path, name),
    'vm-delete-snapshot': ({ path, name }) => vms.deleteSnapshot(path, name),
  };

  return async function machines(request) {
    const op = request?.op;
    if (!Object.hasOwn(actions, op)) return { ok: false, error: 'Unknown request.', errorZh: '唔識呢個要求。' };
    if (op !== 'check' && platform !== 'win32') return { ok: false, error: 'These tools work on Windows only.', errorZh: '呢啲工具淨係 Windows 用得。' };
    try { return { ok: true, value: await actions[op](request) }; }
    catch (e) {
      const [error, errorZh] = e?.code === 'EEXIST' ? ['A file with that name is already there.', '嗰度已經有個同名檔案。']
        : e?.code === 'ENOENT' ? ['That file or folder was not found.', '搵唔到嗰個檔案或者資料夾。']
        : e?.code === 'EACCES' || e?.code === 'EPERM' ? ['Windows does not let this account read or write there.', 'Windows 唔俾呢個帳戶喺嗰度讀寫。']
        : [e?.message || String(e), e?.zh];
      return { ok: false, error, errorZh };
    }
  };
}
