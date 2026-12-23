// Which tools this computer has. Git features work without rad, and there is no Radicle node for
// Windows, so each tool is reported on its own.
import { spawn } from 'node:child_process';

/** Runs `cmd args` and resolves { ok, out }. Never goes through a shell. */
export function probe(cmd, args, timeoutMs = 10_000) {
  return new Promise((done) => {
    let out = '';
    let child;
    try { child = spawn(cmd, args, { windowsHide: true }); }
    catch { done({ ok: false, out: '' }); return; }
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on('data', (d) => { out += d; });
    child.on('error', () => { clearTimeout(timer); done({ ok: false, out }); });
    child.on('close', (code) => { clearTimeout(timer); done({ ok: code === 0, out }); });
  });
}

export async function localCapabilities(run = probe) {
  const [git, rad, docker] = await Promise.all([
    run('git', ['--version']),
    run(process.env.RAD_BIN || 'rad', ['--version']),
    run('docker', ['version', '--format', '{{.Client.Version}}']),
  ]);
  return { git: git.ok, rad: rad.ok, docker: docker.ok, version: rad.ok ? rad.out.trim() : undefined, state: 'ready' };
}
