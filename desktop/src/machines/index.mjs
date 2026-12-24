// The requests the Machine tools page can make. They always act on this computer, never on a host.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { release, version } from 'node:os';
import { run as runProgram } from './run.mjs';
import { attached, createVhd, inspect, listFolder, setAttached } from './disks.mjs';
import { createVms, findVmrun, machineFiles } from './vms.mjs';

export function createMachines({ run = runProgram, platform = process.platform, env = process.env, appData, documents, vmrun = () => findVmrun(env), files = () => machineFiles({ appData, documents }) }) {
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
    'disk-create': ({ path, gigabytes }) => createVhd(path, gigabytes),
    'disk-state': async ({ path }) => ({ attached: await attached(run, path) }),
    'disk-attach': ({ path }) => setAttached(run, path, true),
    'disk-detach': ({ path }) => setAttached(run, path, false),
    'vm-list': () => vms.list(),
    'vm-start': ({ path }) => vms.start(path),
    'vm-stop': ({ path }) => vms.stop(path),
    'vm-snapshots': ({ path }) => vms.snapshots(path),
    'vm-snapshot': ({ path, name }) => vms.snapshot(path, name),
  };

  return async function machines(request) {
    const op = request?.op;
    if (!Object.hasOwn(actions, op)) return { ok: false, error: 'Unknown request.' };
    if (op !== 'check' && platform !== 'win32') return { ok: false, error: 'These tools work on Windows only.' };
    try { return { ok: true, value: await actions[op](request) }; }
    catch (e) {
      const why = e?.code === 'EEXIST' ? 'A file with that name is already there.' : e?.code === 'ENOENT' ? 'That file or folder was not found.' : e?.code === 'EACCES' || e?.code === 'EPERM' ? 'Windows does not let this account read or write there.' : e?.message || String(e);
      return { ok: false, error: why };
    }
  };
}
