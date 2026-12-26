// Shows the live folder in File Explorer as a drive letter, with Windows' own WebDAV client and no
// extra driver, and puts it back each time the app starts, so it stays mounted. The letter is the
// person's choice among the free ones. Nothing here needs administrator rights.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const LETTER = /^[D-Z]$/;
const net = (args) => new Promise((done) => execFile('net', args, { windowsHide: true, timeout: 60_000 }, (e, out, err) => done({ ok: !e, output: String(out), error: e ? String(err || e.message).trim() : undefined })));

export function createLiveMount({ live, file, platform = process.platform, run = net, exists = existsSync }) {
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
      await live.start();
      const r = await run(['use', `${letter}:`, live.unc(), '/persistent:no']);
      if (!r.ok) {
        return { ok: false, error: /\b(67|53|1060)\b|WebClient/i.test(r.error ?? '') ? 'Windows could not open the folder: its WebDAV client (the WebClient service) is missing or switched off. It comes with Windows 10 and 11; on Windows Server it has to be added first. The copy in Documents works without it.' : r.error };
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
      await live.start();
      if (exists(`${letter}:\\`)) await run(['use', `${letter}:`, '/delete', '/y']);
      const r = await run(['use', `${letter}:`, live.unc(), '/persistent:no']);
      return r.ok ? { ok: true, letter } : { ok: false, error: r.error };
    },
  };
}
