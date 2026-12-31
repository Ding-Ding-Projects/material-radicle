// Finding seeds and making sure a repository gets copied ("eaten") by other nodes.
//
// findSeeds lists the nodes worth connecting to: the public community seeds Radicle ships with,
// the nodes this node has sessions with, and every node in its routing table, each with whether
// its address answers now, how fast, and how many repositories it is known to hold.
//
// ensureEaten runs in the background: it connects to seeds, announces, then checks from the node
// which other nodes hold the newest version, and tries again and further seeds with pauses, up to
// a limit, until the wanted number of copies is there. It is done only when other nodes really
// hold the newest version, as `rad sync status` reports it.
import { connect as tcp } from 'node:net';
import { run } from './git.mjs';
import { holders, PUBLIC_SEEDS, readVisibility } from './share-out.mjs';

const RAD = process.env.RAD_BIN ?? 'rad';
const RID = /^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const ADDRESS = /^(z6Mk[1-9A-HJ-NP-Za-km-z]{20,60})@([A-Za-z0-9.-]{1,253}|\[[0-9a-fA-F:]+\]):(\d{1,5})$/;
const rad = (args, ms = 60_000) => run(RAD, args, undefined, undefined, ms);
const ok = (value) => ({ ok: true, output: JSON.stringify(value) });
const no = (error) => ({ ok: false, output: '', error });

/** How long the address takes to accept a connection, or null when it does not within the time. */
function reach(host, port, timeoutMs = 4000) {
  return new Promise((done) => {
    const started = Date.now();
    const s = tcp({ host: host.replace(/^\[|\]$/g, ''), port, timeout: timeoutMs });
    const end = (v) => { s.destroy(); done(v); };
    s.once('connect', () => end(Date.now() - started));
    s.once('timeout', () => end(null));
    s.once('error', () => end(null));
  });
}

/** Sessions from `rad node status`: node id, address and whether it is connected now. */
export function sessions(text) {
  const out = [];
  for (const line of String(text).split('\n')) {
    const m = /(z6Mk[1-9A-HJ-NP-Za-km-z]{20,60})\s+(\S+:\d+)\s+([✓✗!•])/.exec(line);
    if (m) out.push({ nid: m[1], address: `${m[1]}@${m[2]}`, connected: m[3] === '✓' });
  }
  return out;
}

export async function findSeeds({ check = true } = {}) {
  const [status, routing, self] = await Promise.all([rad(['node', 'status'], 20_000), rad(['node', 'routing', '--json'], 30_000), rad(['self', '--nid'], 10_000)]);
  const me = (self.output.match(/z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}/) ?? [''])[0];
  const counts = new Map();
  for (const line of String(routing.output).split('\n')) {
    try { const e = JSON.parse(line); if (e?.nid) counts.set(e.nid, (counts.get(e.nid) ?? 0) + 1); } catch { /* not a line of JSON */ }
  }
  const byNid = new Map();
  for (const s of PUBLIC_SEEDS) { const nid = s.address.split('@')[0]; byNid.set(nid, { nid, name: s.name, address: s.address, public: true, connected: false }); }
  for (const s of sessions(status.output)) byNid.set(s.nid, { ...byNid.get(s.nid), nid: s.nid, address: s.address, connected: s.connected, name: byNid.get(s.nid)?.name ?? '' });
  for (const nid of counts.keys()) if (!byNid.has(nid)) byNid.set(nid, { nid, name: '', address: '', connected: false });
  byNid.delete(me);
  const list = [...byNid.values()].map((n) => ({ ...n, repos: counts.get(n.nid) ?? 0 }));
  if (check) {
    await Promise.all(list.map(async (n) => {
      const m = ADDRESS.exec(n.address ?? '');
      n.ms = m ? await reach(m[2], Number(m[3])) : null;
      n.reachable = n.ms !== null && n.ms !== undefined;
    }));
  }
  list.sort((a, b) => Number(b.connected) - Number(a.connected) || Number(Boolean(b.public)) - Number(Boolean(a.public)) || (b.repos - a.repos));
  return ok({ seeds: list, nodeRunning: /running/i.test(status.output) });
}

const jobs = new Map(); // rid -> job

/** Starts making sure `rid` gets copied by `want` other nodes. Returns at once; read with eat-status. */
export async function ensureEaten(op, { pause = 20_000, rounds = 8 } = {}) {
  if (!RID.test(op.rid ?? '')) return no('Not a repository id.');
  if (await readVisibility(op.rid) !== 'public') return no('Public mirroring requires a verified public project.');
  const running = jobs.get(op.rid);
  if (running?.state === 'running') return ok(running);
  const want = Math.min(10, Math.max(1, Number(op.want) || 1));
  const job = { rid: op.rid, want, state: 'running', round: 0, rounds, tried: [], nodes: [], copies: 0, note: '', started: Date.now() };
  jobs.set(op.rid, job);
  (async () => {
    const status = await rad(['node', 'status'], 20_000);
    if (!/running/i.test(status.output)) await rad(['node', 'start'], 60_000);
    await rad(['seed', op.rid, '--no-fetch'], 30_000);
    const seeds = JSON.parse((await findSeeds()).output).seeds.filter((s) => s.address && s.reachable !== false);
    if (!seeds.length) job.note = 'No seed answered from this host. Check its internet connection.';
    for (job.round = 1; job.round <= rounds && job.state === 'running'; job.round++) {
      // Each round connects to two more seeds it has not tried yet.
      for (const s of seeds.filter((x) => !job.tried.includes(x.nid)).slice(0, 2)) {
        job.tried.push(s.nid);
        job.note = `Connecting to ${s.name || s.nid.slice(0, 12)}`;
        await rad(['node', 'connect', s.address, '--timeout', '30s'], 45_000);
      }
      job.note = 'Telling the network about it';
      await rad(['sync', op.rid, '--announce', '--timeout', '60s'], 90_000);
      const now = holders((await rad(['sync', 'status', op.rid], 30_000)).output);
      job.nodes = now;
      job.copies = now.filter((n) => n.inSync).length;
      if (job.copies >= want) { job.state = 'done'; job.note = ''; break; }
      if (job.round < rounds) { job.note = `Waiting before the next try (${job.round} of ${rounds})`; await new Promise((r) => setTimeout(r, pause)); }
    }
    job.round = Math.min(job.round, rounds);
    if (job.state === 'running') {
      job.state = 'short';
      job.note = job.copies
        ? `Only ${job.copies} of the ${want} wanted copies after ${rounds} tries. The ones that took it keep it.`
        : `No other node took a copy after ${rounds} tries. Public seeds take new repositories only sometimes. A second host of your own that keeps a copy is the sure way.`;
    }
    job.ended = Date.now();
  })().catch((e) => { job.state = 'failed'; job.note = e.message; job.ended = Date.now(); });
  return ok(job);
}

export function eatStatus(rid) { return ok(jobs.get(rid) ?? null); }
export function stopEating(rid) { const j = jobs.get(rid); if (j && j.state === 'running') { j.state = 'stopped'; j.note = 'Stopped.'; } return ok(j ?? null); }
