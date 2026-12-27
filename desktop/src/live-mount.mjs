// Shows the live folder in File Explorer as a drive letter, with Windows' own WebDAV client and no
// extra driver, and puts it back each time the app starts, so it stays mounted. The letter is the
// person's choice among the free ones. Nothing here needs administrator rights.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LETTER = /^[D-Z]$/;
const net = (args) => new Promise((done) => execFile('net', args, { windowsHide: true, timeout: 60_000 }, (e, out, err) => done({ ok: !e, output: String(out), error: e ? String(err || e.message).trim() : undefined })));

// Windows keeps its WebDAV client asleep until something asks for it, and "net use" does not ask, so
// it fails with error 67 on a freshly started computer. Windows registers a start signal for the
// service that any signed-in user may send; this sends it and waits. It changes no setting.
const WAKE = `$s = Get-Service WebClient -ErrorAction SilentlyContinue
if (-not $s) { 'missing'; exit }
if ($s.StartType -eq 'Disabled') { 'disabled'; exit }
if ($s.Status -ne 'Running') {
  $p = New-Object System.Diagnostics.Eventing.EventProvider ([guid]'22b6d684-fa63-4578-87c9-effcbe6643c7')
  $d = New-Object System.Diagnostics.Eventing.EventDescriptor 1,0,0,4,0,0,0
  [void]$p.WriteEvent([ref]$d, [guid]::Empty, 0, [IntPtr]::Zero)
  $p.Dispose()
  try { $s.WaitForStatus('Running', [TimeSpan]::FromSeconds(20)) } catch {}
  $s.Refresh()
}
if ($s.Status -eq 'Running') { 'running' } else { 'asleep' }`;
const wakeClient = () => new Promise((done) => execFile(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(WAKE, 'utf16le').toString('base64')], { windowsHide: true, timeout: 45_000 }, (e, out) => done(/\b(missing|disabled|running|asleep)\b/.exec(String(out))?.[1] ?? 'unknown')));

const WHY = {
  missing: 'This Windows has no WebDAV client, which the live folder needs. Windows Server has to add it first. The copy in Documents works without it.',
  disabled: 'The WebClient service is switched off on this computer. Open Services in Windows, set WebClient to Manual, then try again. The copy in Documents works without it.',
};

export function createLiveMount({ live, file, platform = process.platform, run = net, exists = existsSync, wake = wakeClient }) {
  const saved = () => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return {}; } };
  const save = (v) => writeFileSync(file, JSON.stringify(v));

  return {
    supported: () => platform === 'win32',
    free: () => 'DEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter((l) => !exists(`${l}:\\`)),
    status: () => ({ supported: platform === 'win32', letter: saved().letter ?? '', address: live.address(), unc: live.unc() }),
    async mount(letter) {
      if (platform !== 'win32') return { ok: false, error: 'A drive letter is a Windows feature. On this system, open the address in your file manager.' };
      if (!LETTER.test(letter ?? '')) return { ok: false, error: 'Choose a drive letter from D to Z.' };
      if (exists(`${letter}:\\`)) return { ok: false, error: `${letter}: is already in use. Choose another letter.` };
      const client = await wake();
      if (WHY[client]) return { ok: false, error: WHY[client] };
      await live.start();
      const r = await run(['use', `${letter}:`, live.unc(), '/persistent:no']);
      if (!r.ok) {
        return { ok: false, error: /\b(67|53|1060)\b|WebClient/i.test(r.error ?? '') ? 'Windows did not start its WebDAV client (the WebClient service), so the drive could not be shown. Wait a moment and try again. The copy in Documents works without it.' : r.error };
      }
      save({ letter });
      return { ok: true, letter, message: `Your working copies are in File Explorer as ${letter}:` };
    },
    async unmount() {
      const { letter } = saved();
      if (letter && platform === 'win32') await run(['use', `${letter}:`, '/delete', '/y']);
      save({});
      await live.stop();
      return { ok: true };
    },
    /** At start: put the letter back if one was chosen. */
    async restore() {
      const { letter } = saved();
      if (!letter || platform !== 'win32') return { ok: true };
      await wake();
      await live.start();
      if (exists(`${letter}:\\`)) await run(['use', `${letter}:`, '/delete', '/y']);
      const r = await run(['use', `${letter}:`, live.unc(), '/persistent:no']);
      return r.ok ? { ok: true, letter } : { ok: false, error: r.error };
    },
  };
}
