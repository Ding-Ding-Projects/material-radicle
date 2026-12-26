// Hand over: another host of the user's keeps a repository and keeps offering it to the network,
// so this computer can be switched off. The other host uses its own node identity and only seeds;
// the user's key never leaves where it is.
//
// On the other host, handover-ready starts its node and sets it to seed the repository, and
// answers with its node id. On this host, handover-start connects to it (this side dials, so it
// works when this computer is behind a home router), announces, and waits until the other host
// holds the newest version, checked with `rad sync status`. The other host then runs seeds-eat.
import { run } from './git.mjs';
import { holders } from './share-out.mjs';

const RAD = process.env.RAD_BIN ?? 'rad';
const RID = /^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const ADDRESS = /^(z6Mk[1-9A-HJ-NP-Za-km-z]{20,60})@([A-Za-z0-9.-]{1,253}|\[[0-9a-fA-F:]+\]):(\d{1,5})$/;
const rad = (args, ms = 60_000) => run(RAD, args, undefined, undefined, ms);
const no = (error) => ({ ok: false, output: '', error });
/** `rad sync status` may shorten node ids with an ellipsis in the middle. */
export const sameNode = (shown, nid) => shown === nid || (shown.includes('…') && nid.startsWith(shown.split('…')[0]) && nid.endsWith(shown.split('…')[1]));
const nidOf = (text) => (String(text).match(/z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}/) ?? [''])[0];

export async function handoverReady(op) {
  if (!RID.test(op.rid ?? '')) return no('Not a repository id.');
  const status = await rad(['node', 'status'], 20_000);
  if (!/running/i.test(status.output)) {
    const started = await rad(['node', 'start'], 60_000);
    if (!started.ok) return no(`Radicle could not start on this host: ${started.error ?? ''}`.trim());
  }
  const seed = await rad(['seed', op.rid, '--no-fetch'], 30_000);
  if (!seed.ok && !/already/i.test(`${seed.error}${seed.output}`)) return no(`This host could not be set to keep it: ${seed.error ?? ''}`.trim());
  const nid = nidOf((await rad(['self', '--nid'], 10_000)).output);
  if (!nid) return no('This host has no Radicle identity yet.');
  return { ok: true, output: JSON.stringify({ nid }) };
}

export async function handoverStart(op, { wait = 120_000, every = 10_000 } = {}) {
  if (!RID.test(op.rid ?? '')) return no('Not a repository id.');
  const m = ADDRESS.exec(op.to ?? '');
  if (!m) return no('The other host\'s address is not complete.');
  const nid = m[1];
  const steps = [];
  const c = await rad(['node', 'connect', op.to, '--timeout', '30s'], 45_000);
  steps.push({ label: 'Connect to the other host', ok: c.ok, detail: c.ok ? '' : (c.error ?? '').slice(0, 200) });
  if (!c.ok) return { ok: false, output: JSON.stringify({ steps, done: false }), error: 'This host could not reach the other host. Check its address and that its Radicle port is open.' };
  const until = Date.now() + wait;
  let done = false;
  while (!done && Date.now() < until) {
    await rad(['sync', op.rid, '--announce', '--timeout', '30s'], 45_000);
    done = holders((await rad(['sync', 'status', op.rid], 30_000)).output).some((h) => sameNode(h.node, nid) && h.inSync);
    if (!done) await new Promise((r) => setTimeout(r, every));
  }
  steps.push({ label: 'Send it to the other host', ok: done, detail: done ? '' : 'It did not arrive in time. Try again.' });
  return { ok: done, output: JSON.stringify({ steps, done }), error: done ? undefined : 'The other host did not get the newest version in time.' };
}
