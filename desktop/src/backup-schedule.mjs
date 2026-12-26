// Scheduled backups. Once a day or a week, at a quiet moment, the host makes the usual encrypted
// backup and the app saves a copy in a folder the person chose on this computer (another drive or
// a cloud folder is best), keeping the newest few. The backup password is kept only encrypted with
// the operating system's own protection (safeStorage), never in plain text. Off until switched on.
import { createWriteStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { copyFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const PERIOD = { day: 24 * 60 * 60_000, week: 7 * 24 * 60 * 60_000 };
const NAME = /^material-radicle-[\w.-]+\.mrbackup$/;

/**
 * run(op) runs on the host in use; hostUrl() is its address, or null for this computer, where
 * localPath(name) gives the backup's file. busy() says whether work is running.
 */
export function createBackupSchedule({ file, safeStorage, run, hostUrl, localPath, busy = async () => false, fetchImpl = fetch, now = Date.now, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const read = () => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return {}; } };
  const write = (v) => writeFileSync(file, JSON.stringify(v));
  let running = false;

  async function save(name, folder) {
    const dest = join(folder, name);
    const url = hostUrl();
    if (!url) { await copyFile(localPath(name), dest); return dest; }
    const t = await run({ op: 'backup-download', name });
    const ticket = t.ok ? JSON.parse(t.output) : null;
    if (!ticket?.url) throw new Error(t.error ?? 'The host did not hand over the backup.');
    const res = await fetchImpl(`${url}${ticket.url}`, { redirect: 'error' });
    if (!res.ok || !res.body) throw new Error(`The host answered ${res.status} for the backup.`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
    return dest;
  }

  async function prune(folder, keep) {
    const mine = (await readdir(folder)).filter((n) => NAME.test(n)).sort();
    for (const n of mine.slice(0, Math.max(0, mine.length - keep))) await rm(join(folder, n), { force: true });
  }

  return {
    status() {
      const s = read();
      return { every: s.every ?? 'off', folder: s.folder ?? '', keep: s.keep ?? 5, hasPassword: Boolean(s.password), last: s.last ?? null, lastError: s.lastError ?? null, canKeepPassword: safeStorage.isEncryptionAvailable() };
    },
    set({ every, folder, keep, password }) {
      const s = read();
      if (every !== undefined) { if (!['off', 'day', 'week'].includes(every)) return { ok: false, error: 'Choose off, daily or weekly.' }; s.every = every; }
      if (folder !== undefined) { if (typeof folder !== 'string' || (folder && !existsSync(folder))) return { ok: false, error: 'That folder is not there.' }; s.folder = folder; }
      if (keep !== undefined) s.keep = Math.min(50, Math.max(1, Number(keep) || 5));
      if (password !== undefined) {
        if (typeof password !== 'string' || password.length < 8) return { ok: false, error: 'Use a password of at least 8 characters.' };
        if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: 'This computer cannot keep the password safely, so scheduled backups cannot run here.' };
        s.password = safeStorage.encryptString(password).toString('base64');
      }
      write(s);
      return { ok: true };
    },
    /** One backup now if it is due (or forced), returns what happened. */
    async tick({ force = false } = {}) {
      const s = read();
      if (running || (!force && (s.every ?? 'off') === 'off')) return { ok: true, skipped: 'off' };
      if (!s.password || !s.folder) return { ok: false, error: 'Choose a folder and a password for scheduled backups.' };
      if (!force && s.last && now() - s.last < PERIOD[s.every] - 60_000) return { ok: true, skipped: 'not due' };
      if (await busy()) return { ok: true, skipped: 'busy' };
      running = true;
      try {
        const password = safeStorage.decryptString(Buffer.from(s.password, 'base64'));
        const made = await run({ op: 'backup-make', password, parts: ['identity', 'repositories', 'workingCopies', 'storage', 'signIn'] });
        if (!made.ok) throw new Error(made.error ?? 'The backup did not start.');
        const { name } = JSON.parse(made.output);
        for (let i = 0; i < 24 * 60 * 6; i++) { // up to a day, every 10 seconds
          const st = JSON.parse((await run({ op: 'backup-status', name })).output || 'null');
          if (st?.state === 'done') break;
          if (!st || st.state === 'failed') throw new Error(st?.error ?? 'The backup stopped.');
          await wait(10_000);
        }
        const dest = await save(name, s.folder);
        await prune(s.folder, s.keep ?? 5);
        write({ ...read(), last: now(), lastError: null });
        return { ok: true, path: dest };
      } catch (e) {
        write({ ...read(), lastError: e.message });
        return { ok: false, error: e.message };
      } finally { running = false; }
    },
  };
}
