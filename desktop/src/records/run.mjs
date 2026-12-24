import { spawn } from 'node:child_process';

/** Runs a program with an argument list, never through a shell. */
export function run(command, args, input, timeoutMs = 60_000) {
  return new Promise((resolve) => {
    let out = '', err = '';
    let child;
    try { child = spawn(command, args, { windowsHide: true, env: { ...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1' } }); }
    catch (e) { resolve({ ok: false, output: '', error: String(e) }); return; }
    const t = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => { clearTimeout(t); resolve({ ok: false, output: out, error: e.code === 'ENOENT' ? `${command} is not installed on this computer.` : e.message }); });
    child.on('close', (code) => { clearTimeout(t); resolve({ ok: code === 0, output: out, error: code === 0 ? undefined : err.trim() || `${command} exited with code ${code}` }); });
    child.stdin.on('error', () => {});
    child.stdin.end(input ?? '');
  });
}
