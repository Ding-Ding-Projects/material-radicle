// "Upload": everything needed for a repository to be on other nodes, done in order by itself.
// The node is started if it is off, this node is set to seed the repository, the public seeds
// are connected when no peer is, the repository is announced, and the answer says which nodes
// hold the newest version, read from the node and never assumed.
import { run } from './git.mjs';

const RAD = process.env.RAD_BIN ?? 'rad';
const RID = /^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/;
/** The public community seeds Radicle itself ships with (radicle crate, node config). */
export const PUBLIC_SEEDS = [
  { name: 'iris', address: 'z6MkrLMMsiPWUcNPHcRajuMi9mDfYckSoJyPwwnknocNYPm7@iris.radicle.network:8776' },
  { name: 'rosa', address: 'z6Mkmqogy2qEM2ummccUthFEaaHvyYmYBYh3dbe9W4ebScxo@rosa.radicle.network:8776' },
];

const rad = (args, ms = 60_000) => run(RAD, args, undefined, undefined, ms);
const connected = (status) => (status.output.match(/✓\s+↗|✓\s+↘/g) ?? []).length;

/** Nodes that hold this repository, from `rad sync status`: in sync (✓) or behind (✗). */
export function holders(text) {
  const out = [];
  for (const line of String(text).split('\n')) {
    const m = /│\s*(\(you\)|z6Mk[\w.…]+)\s+(\S+)?\s+([✓✗!•])\s/.exec(line);
    if (m && m[1] !== '(you)') out.push({ node: m[1], alias: m[2] ?? '', inSync: m[3] === '✓' });
  }
  return out;
}

export async function shareOut(op) {
  if (!RID.test(op.rid ?? '')) return { ok: false, output: '', error: 'Not a repository id.' };
  const steps = [];
  const step = (label, ok, detail = '') => { steps.push({ label, ok, detail }); return ok; };
  // 1. The node.
  let status = await rad(['node', 'status'], 20_000);
  if (!/running/i.test(status.output)) {
    const started = await rad(['node', 'start'], 60_000);
    status = await rad(['node', 'status'], 20_000);
    if (!step('Start Radicle on the host', /running/i.test(status.output), started.error ?? '')) return done(steps, op.rid, 'Radicle did not start on the host, so nothing could be sent. The Node page shows why.');
  } else step('Radicle is running on the host', true);
  // 2. This node seeds the repository, which announcing needs.
  const seeded = await rad(['seed', op.rid, '--no-fetch'], 30_000);
  step('Keep a copy on this host', seeded.ok, seeded.ok ? '' : seeded.error ?? '');
  // 3. Peers: connect to the public seeds when there is none.
  if (connected(status) === 0) {
    for (const s of PUBLIC_SEEDS) {
      const c = await rad(['node', 'connect', s.address, '--timeout', '30s'], 45_000);
      step(`Connect to the public server ${s.name}`, c.ok, c.ok ? '' : c.error ?? '');
    }
  } else step(`Connected to ${connected(status)} other computer${connected(status) === 1 ? '' : 's'}`, true);
  // 4. Announce. A repository nobody else has cannot be fetched, so only announcing is asked for.
  const announced = await rad(['sync', op.rid, '--announce', '--timeout', `${Math.min(120, Math.max(10, Number(op.timeout) || 60))}s`], 150_000);
  step('Tell the network about it', announced.ok, announced.ok ? announced.output.trim().split('\n').pop() : (announced.error ?? '').split('\n').pop());
  return done(steps, op.rid);
}

async function done(steps, rid, error) {
  const status = await rad(['sync', 'status', rid], 30_000);
  const nodes = holders(status.output);
  const copies = nodes.filter((n) => n.inSync).length;
  return { ok: !error, output: JSON.stringify({ steps, nodes, copies, safe: copies > 0 }), error };
}
