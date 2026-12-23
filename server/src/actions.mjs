// One place that turns an app action into work, shared by the web host and the desktop app.
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { buildArgs } from './bridge.mjs';
import { runGit, workingCopies, run, WORKSPACE } from './git.mjs';
import { mergePatch } from './merge.mjs';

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

/** Runs one action. `rad` runs a rad command with an argument list and returns { ok, output, error }. */
export async function runAction(op, rad = (args) => run(RAD, args, undefined, undefined, 60_000)) {
  if (typeof op?.op !== 'string') return { ok: false, output: '', error: 'That action is not allowed.' };
  if (op.op.startsWith('git-') || op.op.startsWith('lfs-')) return runGit(op);
  if (op.op === 'node-logs') return nodeLogs(op.lines);
  if (op.op === 'patch-checkout') return patchCheckout(op);
  if (op.op === 'patch-merge') return mergePatch(op);
  const args = buildArgs(op);
  if (!args) return { ok: false, output: '', error: 'That action is not allowed.' };
  const r = await rad(args);
  // `rad node events --timeout` exits non-zero when no event came in time; that is not a failure.
  if (op.op === 'node-events' && !r.ok && (/timed out/i.test(r.error ?? '') || !/error/i.test(r.error ?? ''))) return { ok: true, output: r.output || 'No events in that time.' };
  return r;
}
