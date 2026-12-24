// The GitHub sync queue on disk. Every step is written down before it starts and again when it
// ends. A write goes to a new file that is flushed to the disk, then renamed over the old one, so a
// closed app, a killed process or a Windows crash leaves either the old queue or the new one, never
// half of each. On the next start the queue continues at the step that was started but not ended.
import { open, readFile, rename, mkdir, unlink } from 'node:fs/promises';
import { dirname } from 'node:path';

export const JOURNAL_VERSION = 1;
const LOG_LINES = 200;

/**
 * On Windows a rename over a file that another program has open (a virus scanner, the search
 * indexer, or a reader of the queue) fails for a moment. It is tried again for up to 3 seconds.
 */
export async function renameRetrying(from, to) {
  for (let i = 0; ; i++) {
    try { await rename(from, to); return; }
    catch (e) {
      if (i >= 30 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e;
      await new Promise((r) => setTimeout(r, 20 + i * 5));
    }
  }
}

/** Writes `text` to `file` so that a crash leaves the old file or the new one. */
export async function writeAtomic(file, text) {
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  const temp = `${file}.${process.pid}.new`;
  const handle = await open(temp, 'w', 0o600);
  try {
    await handle.writeFile(text, 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }
  await renameRetrying(temp, file);
  // The rename itself is kept only once the folder is flushed too. Windows cannot open a folder
  // for this; there the rename is already written through.
  try {
    const folder = await open(dirname(file), 'r');
    try { await folder.sync(); } finally { await folder.close(); }
  } catch { /* not possible on this system */ }
}

/** An empty queue. */
export const emptyQueue = () => ({ version: JOURNAL_VERSION, items: [], paused: false, stopAfter: false, startedAt: 0, savedAt: 0, notice: null, log: [] });

/** Reads the queue. A missing file is an empty queue; a damaged one is kept aside and reported. */
export async function loadQueue(file) {
  let text;
  try { text = await readFile(file, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return emptyQueue();
    throw e;
  }
  try {
    const q = JSON.parse(text);
    if (!q || q.version !== JOURNAL_VERSION || !Array.isArray(q.items)) throw new Error('not a queue');
    return { ...emptyQueue(), ...q, log: Array.isArray(q.log) ? q.log.slice(-LOG_LINES) : [] };
  } catch {
    await rename(file, `${file}.damaged`).catch(() => {});
    return { ...emptyQueue(), notice: { kind: 'damaged', at: Date.now() } };
  }
}

export async function saveQueue(file, q) {
  q.savedAt = Date.now();
  q.log = q.log.slice(-LOG_LINES);
  await writeAtomic(file, JSON.stringify(q));
}

export async function removeQueue(file) {
  await unlink(file).catch(() => {});
}

/**
 * The step that was running when the process stopped: an item that is running with a step that
 * was started and never ended. Returns { item, step } or null.
 */
export function interrupted(q) {
  for (const item of q.items) {
    if (item.state !== 'running') continue;
    const step = item.steps.find((s) => s.state === 'started');
    if (step) return { item, step };
  }
  return null;
}

/** Adds one line to the queue's log. Lines never hold a secret: callers pass names and states. */
export function logLine(q, text, now = Date.now()) {
  q.log.push({ at: now, text: String(text).slice(0, 300) });
  if (q.log.length > LOG_LINES) q.log.splice(0, q.log.length - LOG_LINES);
}
