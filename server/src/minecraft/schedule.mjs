// A daily restart and a daily backup for one server, by the clock of the host. Only backups the
// schedule made are ever thrown away by it.
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { refuse } from './say.mjs';

export const JOBS = ['restart', 'backup'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMPTY = { restartAt: '', backupAt: '', keep: 7, done: {}, last: {} };

export async function read(dir) {
  try { return { ...EMPTY, ...JSON.parse(await readFile(join(dir, 'schedule.json'), 'utf8')) }; } catch { return structuredClone(EMPTY); }
}

export async function write(dir, value) {
  const path = join(dir, 'schedule.json');
  await writeFile(`${path}.tmp`, JSON.stringify(value, null, 1));
  await rename(`${path}.tmp`, path);
}

const day = (now) => `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
const clock = (now) => `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
export const due = (s, job, now) => Boolean(s[`${job}At`]) && s.done[job] !== day(now) && clock(now) >= s[`${job}At`];
export const mark = (s, job, now) => { s.done[job] = day(now); };

/** The owner's choice, checked. A time already past today first counts tomorrow. */
export function chosen(before, { restartAt = '', backupAt = '', keep = 7 }, now) {
  if (![restartAt, backupAt].every((t) => t === '' || TIME.test(t))) refuse('Write the time as hours and minutes, for example 04:00.', '時間要寫成鐘同分，例如 04:00。');
  if (!(Number.isInteger(keep) && keep >= 1 && keep <= 60)) refuse('Keep from 1 to 60 scheduled backups.', '排程備份可以留 1 至 60 份。');
  const next = { ...before, restartAt, backupAt, keep, done: {} };
  for (const job of JOBS) if (due(next, job, now)) mark(next, job, now);
  return next;
}
