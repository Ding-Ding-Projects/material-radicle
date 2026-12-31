// "Upload": everything needed for a repository to be on other nodes, done in order by itself.
// The node is started if it is off, this node is set to seed the repository, the public seeds
// are contacted only for public projects, the repository is announced, and the answer says which nodes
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


/** Nodes that hold this repository, from `rad sync status`: in sync (✓) or behind (✗). */
export function holders(text) {
  const out = [];
  for (const line of String(text).split('\n')) {
    const m = /│\s*(\(you\)|z6Mk[\w.…]+)\s+(\S+)?\s+([✓✗!•])\s/.exec(line);
    if (m && m[1] !== '(you)') out.push({ node: m[1], alias: m[2] ?? '', inSync: m[3] === '✓' });
  }
  return out;
}

export async function readVisibility(rid, execute = rad) {
  const reply = await execute(['inspect', rid, '--identity'], 20000);
  if (!reply.ok) return null;
  try {
    const doc = JSON.parse(reply.output.slice(reply.output.indexOf('{')));
    if (!Array.isArray(doc.delegates) || !doc.delegates.length) return null;
    // Public is the implicit visibility in older identity documents.
    if (!Object.hasOwn(doc, 'visibility')) return 'public';
    return ['public', 'private'].includes(doc.visibility?.type) ? doc.visibility.type : null;
  } catch { return null; }
}

export async function shareOut(op, execute = rad) {
  if (!RID.test(op.rid ?? '')) return { ok: false, output: '', error: 'Not a repository id.' };
  const visibility = await readVisibility(op.rid, execute);
  if (!visibility) return { ok: false, output: '', error: 'Could not verify visibility. Nothing was announced.' };
  const steps = [];
  const step = (label, ok, detail = '') => steps.push({ label, ok, detail });
  const running = r => r.ok && /node is running/i.test(r.output);
  let status = await execute(['node', 'status'], 20000);
  if (!running(status)) {
    await execute(['node', 'start'], 60000);
    status = await execute(['node', 'status'], 20000);
    if (!running(status)) return { ok: false, output: '', error: 'Start Radicle before syncing.' };
  }
  const seeded = await execute(['seed', op.rid, '--no-fetch'], 30000);
  if (!seeded.ok) return { ok: false, output: '', error: seeded.error || 'Could not enable local seeding.' };
  step('Keep a copy on this host', true);
  if (visibility === 'public') {
    const results = await Promise.all(PUBLIC_SEEDS.map(async seed => {
      const id = seed.address.split('@')[0];
      if (status.output.split('\n').some(line => line.includes(id) && line.includes('✓'))) return { ok: true };
      return execute(['node', 'connect', seed.address, '--timeout', '30s'], 45000);
    }));
    results.forEach((r, i) => step('Connect to ' + PUBLIC_SEEDS[i].name, r.ok, r.error || ''));
  }
  const announced = await execute(['sync', op.rid, '--announce', '--timeout', Math.min(120, Math.max(10, Number(op.timeout) || 60)) + 's'], 150000);
  step('Tell the network about it', announced.ok, announced.error || '');
  const checked = await execute(['sync', 'status', op.rid], 30000);
  const nodes = checked.ok ? holders(checked.output) : [];
  const copies = nodes.filter(n => n.inSync).length;
  const error = !checked.ok ? 'Could not verify other copies.' : !announced.ok && !copies ? 'The announcement was not confirmed.' : undefined;
  return { ok: !error, output: JSON.stringify({ steps, nodes, copies, safe: copies > 0, visibility }), error };
}
