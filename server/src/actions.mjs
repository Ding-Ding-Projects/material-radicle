// One place that turns an app action into work, shared by the web host and the desktop app.
import { restartNode } from './restart-node.mjs';
import { configSet } from './rad-config.mjs';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { buildArgs } from './bridge.mjs';
import { withChanged, runGit, workingCopies, unpushedCopies, run, WORKSPACE } from './git.mjs';
import { mergePatch } from './merge.mjs';
import { createCopies } from './copies.mjs';
import { runExtensions } from './extensions.mjs';
import { runApi } from './api-send.mjs';
import { hostMinecraft } from './minecraft/manager.mjs';
import { runOllama } from './ollama.mjs';
import { hostCi } from './ci.mjs';
import { runGithubSync, startGithubSync } from './github-sync.mjs';
import { runStorage, uploadingInto } from './storage-actions.mjs';
import { runUploads, resumeUploads } from './uploads.mjs';
import { startStorageSync, lockAll } from './storage-disk.mjs';
import { runBackup } from './backup-actions.mjs';

export { startGithubSync };

/** Storage disks sync when idle, and uploads that were cut off by a restart carry on. */
export function startStorage() {
  startStorageSync(uploadingInto);
  resumeUploads().catch((e) => console.error(`Uploads did not resume: ${e.message}`));
}
export { lockAll as lockStorage };

const RAD = process.env.RAD_BIN ?? 'rad';
const RAD_HOME = process.env.RAD_HOME ?? join(homedir(), '.radicle');
const RID = /^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const OID = /^[0-9a-f]{7,64}$/;

/** The last lines of the node's log file, where `rad node logs` reads it, without following it. */
export async function nodeLogs(lines) {
  const n = Math.min(Math.max(Number(lines) || 200, 10), 2000);
  try {
    const text = await readFile(join(RAD_HOME, 'node', 'node.log'), 'utf8');
    return { ok: true, output: text.split('\n').slice(-n - 1).join('\n') };
  } catch {
    return { ok: false, output: '', error: 'The node has not written a log file on this computer yet.' };
  }
}

/** Checks a patch out in the working copy of its repository on the Git page. */
export async function patchCheckout(op) {
  if (!RID.test(op.rid ?? '') || !OID.test(op.id ?? '')) return { ok: false, output: '', error: 'That action is not allowed.' };
  const copy = (await workingCopies()).find((w) => w.rid === op.rid);
  if (!copy) return { ok: false, output: '', error: 'Check this repository out on the Git page first, then check out the patch.' };
  if (op.revision !== undefined && !OID.test(op.revision)) return { ok: false, output: '', error: 'That action is not allowed.' };
  return run(RAD, ['patch', 'checkout', op.id, ...(op.revision ? ['--revision', op.revision] : []), '--force'], join(WORKSPACE, copy.name));
}

/** Clones a repository into the Git page's workspace (rad clone). */
export async function clone(op) {
  if (!RID.test(op.rid ?? '')) return { ok: false, output: '', error: 'Not a repository id.' };
  const name = typeof op.name === 'string' && /^[A-Za-z0-9._-]{1,100}$/.test(op.name) ? op.name : undefined;
  const seeds = (Array.isArray(op.seeds) ? op.seeds : []).filter((n) => /^z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}$/.test(n)).slice(0, 10);
  const args = ['clone', op.rid, ...(name ? [name] : []), ...(['all', 'followed'].includes(op.scope) ? ['--scope', op.scope] : []), ...seeds.flatMap((n) => ['--seed', n]), '--timeout', '60s'];
  await mkdir(WORKSPACE, { recursive: true });
  return run(RAD, args, WORKSPACE, undefined, 300_000);
}

/** Creates the Radicle identity on a computer that has none. The passphrase goes to rad on stdin only. */
export async function auth(op) {
  if (typeof op.alias !== 'string' || !/^[A-Za-z0-9._-]{1,32}$/.test(op.alias)) return { ok: false, output: '', error: 'Pick an alias of up to 32 letters, digits, dots, dashes or underscores.' };
  const passphrase = typeof op.passphrase === 'string' && op.passphrase.length <= 1024 && !op.passphrase.includes('\n') ? op.passphrase : '';
  const already = await stat(join(RAD_HOME, 'keys', 'radicle')).then(() => true, () => false);
  if (already) return { ok: false, output: '', error: 'This computer already has a Radicle identity. Open Identity to see it.' };
  const created = await run(RAD, ['auth', '--alias', op.alias, '--stdin'], undefined, `${passphrase}\n`, 60_000);
  if (!created.ok) return created;
  const seeded = await configSet({ key: 'node.seedingPolicy.default', value: JSON.stringify('allow') }, args => run(RAD, args));
  if (!seeded.ok) return { ...seeded, error: 'Identity created, but automatic seeding could not be enabled. Check Nodes > Policies.' };
  return created;
}

// Jobs that are still moving data: while one runs, the host computer should not be switched off.
const MOVES = new Set(['git-push', 'git-push-patch', 'git-push-current', 'git-fetch', 'git-pull', 'git-checkout-rid', 'clone', 'sync', 'seed', 'publish', 'patch-merge', 'git-rad-init', 'git-rad-announce', 'share-out', 'handover-start', 'split-git-publish', 'fork', 'lfs-pin', 'lfs-materialize']);
const running = new Map();
let restarting = false;
let jobId = 0;
export const runningJobs = () => [...running.values()];

let copies = null;
/** The one tracker of copies on this host. It retries by itself, with or without a page open. */
export function startCopies() {
  if (!copies) {
    copies = createCopies({ jobs: runningJobs, work: unpushedCopies });
    setInterval(() => { copies.tick().catch((e) => console.error(`Copy check failed: ${e.message}`)); }, 5000).unref();
  }
  return copies;
}

const NID = /^z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}$/;
async function copiesAction(op) {
  const c = startCopies();
  const refused = { ok: false, output: '', error: 'That action is not allowed.' };
  if (op.op === 'copies') return { ok: true, output: JSON.stringify(await c.snapshot()) };
  if (op.op === 'copies-auto') { await c.setAuto(op.auto === true); return { ok: true, output: '' }; }
  if (!RID.test(op.rid ?? '')) return refused;
  if (op.op === 'copies-leave-out') { await c.leaveOut(op.rid, op.out === true); return { ok: true, output: '' }; }
  if (!NID.test(op.nid ?? '')) return refused;
  if (op.op === 'copies-stop') { await c.setStopped(op.rid, op.nid, op.stopped === true); return { ok: true, output: '' }; }
  if (op.op === 'copies-retry') return (await c.retryNow(op.rid, op.nid)) ? { ok: true, output: '' } : { ok: false, output: '', error: 'There is nothing to try for that node.' };
  return refused;
}

/** Runs one action. `rad` runs a rad command with an argument list and returns { ok, output, error }. */
export async function runAction(op, rad = (args) => run(RAD, args, undefined, undefined, 60_000)) {
  if (typeof op?.op !== 'string') return { ok: false, output: '', error: 'That action is not allowed.' };
  if (restarting && (MOVES.has(op.op) || ['node-start', 'node-stop', 'node-restart', 'copies-retry'].includes(op.op))) return { ok: false, output: '', error: 'The node is restarting.' };
  if (op.op === 'node-restart') {
    if (running.size) return { ok: false, output: '', error: 'Wait for transfers to finish before restarting.' };
    restarting = true;
    try { return await restartNode(rad); }
    finally { restarting = false; copies?.changed(); }
  }
  if (op.op === 'copies' || op.op.startsWith('copies-')) return copiesAction(op);
  // The API client and local models change no repository, so the copy watcher is not told.
  if (op.op.startsWith('api-')) return runApi(op);
  if (op.op.startsWith('ollama-')) return runOllama(op);
  // Game servers keep their own folders and processes.
  if (op.op.startsWith('mc-')) return hostMinecraft().action(op);
  // Radicle CI keeps its own broker process and settings; it changes no repository itself.
  if (op.op.startsWith('ci-')) return hostCi().action(op);
  // GitHub sync runs its own queue in the background; each action only reads or changes that queue.
  if (op.op.startsWith('gh-sync-')) return runGithubSync(op);
  // Storage disks and uploads keep their own journals; the copy watcher is not told.
  if (op.op.startsWith('storage-')) return runStorage(op);
  if (op.op.startsWith('upload-')) return runUploads(op);
  // Backups read the whole Radicle home and keep their own progress.
  if (op.op.startsWith('backup-')) return runBackup(op, { busy: () => running.size > 0 });
  if (!MOVES.has(op.op)) {
    try { return await perform(op, rad); } finally { copies?.changed(); }
  }
  const id = ++jobId;
  running.set(id, { id, op: op.op, rid: RID.test(op.rid ?? '') ? op.rid : null, since: Date.now() });
  try { return await perform(op, rad); } finally { running.delete(id); copies?.changed(); }
}

async function perform(op, rad) {
  // Before the other git- actions: runGit does not know this one and would refuse it.
  if (op.op === 'git-bundle') return (await import('./work-files.mjs')).bundleWorkingCopy(op);
  if (op.op.startsWith('git-') || op.op.startsWith('lfs-')) return runGit(op);
  if (op.op.startsWith('ext-')) return runExtensions(op);
  if (op.op === 'node-logs') return nodeLogs(op.lines);
  if (op.op === 'patch-checkout') return patchCheckout(op);
  if (op.op === 'clone') return clone(op);
  if (op.op === 'share-out') return (await import('./share-out.mjs')).shareOut(op);
  if (['work-stat', 'work-list', 'work-read', 'work-mkdir', 'work-delete', 'work-move'].includes(op.op)) return (await import('./work-tree.mjs')).runWorkTree(op);
  if (op.op === 'handover-ready' || op.op === 'handover-start') {
    const h = await import('./handover.mjs');
    return op.op === 'handover-ready' ? h.handoverReady(op) : h.handoverStart(op);
  }
  if (op.op.startsWith('seeds-')) {
    const sd = await import('./seeds.mjs');
    if (op.op === 'seeds-find') return sd.findSeeds({ check: op.check !== false });
    if (op.op === 'seeds-eat') return sd.ensureEaten(op);
    if (op.op === 'seeds-eat-status') return sd.eatStatus(op.rid);
    if (op.op === 'seeds-eat-stop') return sd.stopEating(op.rid);
  }
  if (op.op === 'split-git-publish') {
    // A working copy over Radicle's fetch limit: its history goes out as part repositories and a master.
    const { publishGitSplit } = await import('./split-git.mjs');
    const { safePath } = await import('./git-safe.mjs');
    const dir = safePath(op.dir);
    if (!dir) return { ok: false, output: '', error: 'That folder is not a working copy in the workspace.' };
    const { mkdtemp, rm } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const workRoot = await mkdtemp(join(tmpdir(), 'git-split-'));
    try {
      const r = await publishGitSplit({ dir, name: op.dir, visibility: op.visibility === 'private' ? 'private' : 'public', allow: Array.isArray(op.allow) ? op.allow : [], workRoot, state: {}, save: async () => {} });
      return { ok: true, output: JSON.stringify(r) };
    } catch (e) { return { ok: false, output: '', error: e.message }; } finally { await rm(workRoot, { recursive: true, force: true }); }
  }
  if (op.op.startsWith('work-file-')) {
    const w = await import('./work-files.mjs');
    if (op.op === 'work-file-start') return w.startWorkFile(op);
    if (op.op === 'work-file-cancel') return w.cancelWorkFile(op.id);
    if (op.op === 'work-file-piece' && op.data instanceof Uint8Array) return w.workFilePiece(op.id, op.offset, [Buffer.from(op.data)]);
  }
  if (op.op === 'auth') return auth(op);
  if (op.op === 'seeding-default' && ['allow', 'block'].includes(op.policy)) return configSet({ key: 'node.seedingPolicy.default', value: JSON.stringify(op.policy) }, rad);
  if (op.op === 'seeding-scope' && ['all', 'followed'].includes(op.scope)) return configSet({ key: 'node.seedingPolicy.scope', value: JSON.stringify(op.scope) }, rad);
  if (op.op === 'config-set') return configSet(op, rad);
  if (op.op === 'patch-merge') return mergePatch(op);
  const args = buildArgs(op);
  if (!args) return { ok: false, output: '', error: 'That action is not allowed.' };
  const r = await rad(args);
  // `rad node events --timeout` exits non-zero when no event came in time; that is not a failure.
  if (op.op === 'node-events' && !r.ok && (/timed out/i.test(r.error ?? '') || !/error/i.test(r.error ?? ''))) return { ok: true, output: r.output || 'No events in that time.' };
  return withChanged(op.op, r);
}

/** Daily restarts and backups run while the host or the desktop app does. */
export const startGameSchedules = () => hostMinecraft().startSchedules();

/** When the app closes, every running game server is asked to save and stop. */
export const stopGameServers = () => hostMinecraft().shutdown();
export const gameServersRunning = () => hostMinecraft().running();
