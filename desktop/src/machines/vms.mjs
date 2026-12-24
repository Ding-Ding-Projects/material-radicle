// The VMware Workstation machines already on this computer, driven through its own vmrun tool.
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { problem } from './problem.mjs';

export function findVmrun(env = process.env, exists = existsSync) {
  const bases = [env['ProgramFiles(x86)'], env.ProgramFiles].filter(Boolean);
  return bases.map((b) => join(b, 'VMware', 'VMware Workstation', 'vmrun.exe')).find((p) => exists(p)) ?? null;
}

export function parseSettings(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([^=\s]+)\s*=\s*"(.*)"\s*$/.exec(line);
    if (m) out[m[1].toLowerCase()] = m[2];
  }
  return out;
}

const key = (p) => p.replace(/\//g, '\\').toLowerCase();

/** Machine files VMware itself remembers, plus those in its usual folder. */
export async function machineFiles({ appData, documents }) {
  const found = new Map();
  const add = (p) => { if (extname(p).toLowerCase() === '.vmx' && existsSync(p)) found.set(key(p), p); };
  try {
    const inventory = parseSettings(await readFile(join(appData, 'VMware', 'inventory.vmls'), 'utf8'));
    for (const [k, v] of Object.entries(inventory)) if (/^vmlist\d+\.config$/.test(k)) add(v);
  } catch { /* VMware has no list of its own yet */ }
  const root = join(documents, 'Virtual Machines');
  try {
    for (const dir of await readdir(root, { withFileTypes: true })) {
      if (!dir.isDirectory()) continue;
      for (const name of await readdir(join(root, dir.name)).catch(() => [])) add(join(root, dir.name, name));
    }
  } catch { /* no such folder */ }
  return [...found.values()];
}

export function createVms({ run, vmrun = findVmrun, files }) {
  const need = () => {
    const tool = vmrun();
    if (!tool) throw problem('VMware Workstation is not installed on this computer.', '呢部機冇裝 VMware Workstation。');
    return tool;
  };
  const call = async (args, timeoutMs = 120_000) => {
    const r = await run(need(), ['-T', 'ws', ...args], { timeoutMs });
    if (!r.ok) throw problem(`vmrun said: ${r.error || 'failed'}`, `vmrun 話：${r.error || 'failed'}`);
    return r.output;
  };
  const lines = (text) => text.split(/\r?\n/).slice(1).map((l) => l.trim()).filter(Boolean);
  // Only a machine found on this computer can be acted on, so the page cannot name any other file.
  const known = async (path) => {
    const hit = (await files()).find((p) => typeof path === 'string' && key(p) === key(path));
    if (!hit) throw problem('That machine is not on this computer.', '呢部機冇嗰部虛擬機。');
    return hit;
  };

  const snapshotNames = async (vmx) => lines(await call(['listSnapshots', vmx]));
  // Only a snapshot VMware lists for this machine, and only when the name points to exactly one.
  const oneSnapshot = async (path, name) => {
    const vmx = await known(path);
    const hits = (await snapshotNames(vmx)).filter((n) => n === name).length;
    if (!hits) throw problem('That machine has no snapshot with this name.', '呢部機冇叫呢個名嘅快照。');
    if (hits > 1) throw problem('Two snapshots have this name. Use VMware Workstation to pick the right one.', '有兩個快照同名，喺 VMware Workstation 揀返啱嗰個。');
    return vmx;
  };

  return {
    async list() {
      const running = new Set(lines(await call(['list'])).map(key));
      const out = [];
      for (const path of await files()) {
        const s = parseSettings(await readFile(path, 'utf8').catch(() => ''));
        out.push({ path, name: s.displayname || basename(path, '.vmx'), system: s.guestos || '', cores: Number(s.numvcpus || 1), memoryMb: Number(s.memsize || 0), running: running.has(key(path)) });
      }
      return out.sort((a, b) => a.name.localeCompare(b.name));
    },
    async start(path) { await call(['start', await known(path), 'nogui'], 300_000); },
    /** Starts with its own window, for the parts only a person can do, such as Setup's licence. */
    async open(path) { await call(['start', await known(path), 'gui'], 300_000); },
    async stop(path) { await call(['stop', await known(path), 'soft'], 300_000); },
    async snapshots(path) { return snapshotNames(await known(path)); },
    async restore(path, name) { await call(['revertToSnapshot', await oneSnapshot(path, name), name], 600_000); },
    async deleteSnapshot(path, name) {
      const vmx = await oneSnapshot(path, name);
      await call(['deleteSnapshot', vmx, name], 30 * 60_000);
      if ((await snapshotNames(vmx)).includes(name)) throw problem('VMware still lists that snapshot.', 'VMware 仲見到嗰個快照。');
    },
    async snapshot(path, name) {
      if (typeof name !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,59}$/u.test(name)) throw problem('Use letters, numbers, spaces, dots or dashes, up to 60.', '淨係可以用字母、數字、空格、點同橫線，最多 60 個。');
      await call(['snapshot', await known(path), name], 600_000);
    },
  };
}
