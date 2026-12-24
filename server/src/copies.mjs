// Who holds a copy of each repository, and the host's own retrying when a node has not got the
// newest version. Everything comes from the node: the seeds it knows with their sync status (the
// data behind `rad sync status`), its events, and `rad`. A node counts as having the newest
// version only when the node says it is in sync with this host.
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import * as socket from './node-socket.mjs';
import { run } from './git.mjs';

export const DELAYS = [10, 30, 60, 120, 300, 900].map((s) => s * 1000);
/** How long a freshly told node may stay quiet before it counts as behind. */
const PATIENCE = 30_000;
/** Upload events older than this no longer mean the node is fetching now. */
const UPLOAD_QUIET = 20_000;
const RID = /rad:z[1-9A-HJ-NP-Za-km-z]{20,60}/g;

/** Wait before try number `attempt + 1`, spread by a tenth so nodes are not all tried at once. */
export const delay = (attempt, random = Math.random) => Math.round(DELAYS[Math.min(attempt, DELAYS.length - 1)] * (0.9 + 0.2 * random()));

/** `rad sync status` shortens ids as z6Mkt67…v4N1tRk. Returns the alias shown beside each. */
export function parseAliases(output) {
  const out = [];
  for (const line of String(output).replace(/\x1b\[[0-9;]*m/g, '').split('\n')) {
    const m = /│\s*(z6Mk[1-9A-HJ-NP-Za-km-z]*)(?:…([1-9A-HJ-NP-Za-km-z]+))?\s+(\S+)\s+[✓✗!•]/.exec(line);
    if (m) out.push({ head: m[1], tail: m[2] ?? '', alias: m[3] });
  }
  return out;
}
const aliasFor = (rows, nid) => rows.find((r) => nid.startsWith(r.head) && nid.endsWith(r.tail))?.alias;

/** An upload-pack event, however the node tags it. */
export function uploadOf(event) {
  if (event?.type !== 'uploadPack') return null;
  for (const [key, value] of Object.entries(event)) {
    if (key === 'type' || !value || typeof value !== 'object') continue;
    const kind = key.toLowerCase();
    return { kind, rid: value.rid, remote: value.remote, sent: kind === 'packprogress' ? value.transmitted : undefined };
  }
  return null;
}

const addressOf = (seed) => (seed.addrs ?? []).map((a) => a.addr).find((a) => typeof a === 'string');

export function createCopies(options = {}) {
  const {
    request = socket.request,
    subscribe = socket.subscribe,
    rad = (args) => run(process.env.RAD_BIN ?? 'rad', args, undefined, undefined, 60_000),
    now = Date.now,
    random = Math.random,
    file = join(process.env.RAD_HOME ?? join(homedir(), '.radicle'), 'material-radicle-copies.json'),
    jobs = () => [],
    work = async () => [],
  } = options;

  let saved = null;
  let nid = '';
  let reachable = null;
  let last = { node: 'unreachable', checkedAt: 0, nid: '', repos: [] };
  let loading = null;
  let copiesOfWork = { at: -Infinity, list: [] };
  let pending = null;
  let stopEvents = null;
  const identities = new Map();
  const aliases = new Map();
  const uploads = new Map();
  const online = new Map();
  const inflight = new Set();

  // One reading of the file, however many ask at once.
  const load = () => (loading ??= read_state());
  async function read_state() {
    let data = {};
    try { data = JSON.parse(await readFile(file, 'utf8')); } catch { /* first run */ }
    saved = { auto: data.auto !== false, leftOut: Array.isArray(data.leftOut) ? data.leftOut : [], retries: data.retries ?? {}, versions: data.versions ?? {}, seen: data.seen ?? {}, confirmed: data.confirmed ?? {} };
    return saved;
  }
  async function save() {
    try {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(`${file}.tmp`, JSON.stringify(saved));
      await rename(`${file}.tmp`, file);
    } catch (e) { console.error(`Could not save the copy state: ${e.message}`); }
  }

  /** Every repository in storage, or null when the list cannot be read. */
  async function repositories() {
    const r = await rad(['ls', '--all']);
    if (!r.ok) return null;
    const text = r.output.replace(/\x1b\[[0-9;]*m/g, '').trim();
    const rids = [...new Set(text.split('\n').map((l) => l.match(RID)?.[0]).filter(Boolean))];
    // Nothing printed means no repository. Text that names none is not a list we understand.
    return rids.length || !text || text.includes('Nothing to show') ? rids : null;
  }
  /** Working copies whose current branch has commits that never reached Radicle. */
  async function unpushed() {
    if (now() - copiesOfWork.at < 10_000) return copiesOfWork.list;
    let list;
    try { list = await work(); } catch { list = copiesOfWork.list; }
    copiesOfWork = { at: now(), list };
    return list;
  }
  async function identity(rid) {
    const cached = identities.get(rid);
    if (cached && now() - cached.at < 60_000) return cached.doc;
    const r = await rad(['inspect', rid, '--identity']);
    let doc = cached?.doc ?? null;
    try {
      const next = JSON.parse(r.output.slice(r.output.indexOf('{')));
      if (Array.isArray(next.delegates) && next.delegates.length) doc = next;
    } catch { /* keep what was known */ }
    identities.set(rid, { at: now(), doc });
    return doc;
  }

  async function nodesOf(rid, doc, state) {
    const seeds = (await request({ command: 'seedsFor', rid, namespaces: [nid] })).filter((s) => s.nid !== nid);
    const version = seeds.map((s) => (s.sync?.status === 'synced' ? s.sync.at.oid : s.sync?.local?.oid)).find(Boolean) ?? state.versions[rid]?.oid ?? null;
    if (version && state.versions[rid]?.oid !== version) {
      state.versions[rid] = { oid: version, since: state.versions[rid] ? now() : 0 };
      for (const key of Object.keys(state.retries)) if (key.startsWith(`${rid} `)) state.retries[key] = { attempt: 0, at: null, stopped: state.retries[key].stopped };
      for (const key of Object.keys(state.confirmed)) if (key.startsWith(`${rid} `)) delete state.confirmed[key];
    }
    const since = state.versions[rid]?.since ?? 0;
    if (seeds.some((s) => !aliases.has(s.nid))) {
      const r = await rad(['sync', 'status', rid]);
      const rows = r.ok ? parseAliases(r.output) : [];
      for (const s of seeds) { const a = aliasFor(rows, s.nid); if (a) aliases.set(s.nid, a); }
    }
    const isPrivate = doc?.visibility?.type === 'private';
    const allowed = new Set([...(doc?.delegates ?? []), ...(doc?.visibility?.allow ?? [])]);
    return seeds.map((s) => {
      const key = `${rid} ${s.nid}`;
      const connected = !!s.state?.connected;
      if (connected) {
        if (online.get(s.nid) === false) for (const [k, v] of Object.entries(state.retries)) if (k.endsWith(` ${s.nid}`)) v.at = now();
        state.seen[s.nid] = now();
      } else if (s.state?.disconnected) state.seen[s.nid] = Math.max(state.seen[s.nid] ?? 0, s.state.disconnected.since * 1000);
      online.set(s.nid, connected);
      const up = uploads.get(key);
      const eating = up && !up.done && now() - up.at < UPLOAD_QUIET;
      const synced = s.sync?.status === 'synced';
      const had = s.sync?.status === 'outOfSync' ? s.sync.remote.oid : synced ? s.sync.at.oid : null;
      let nodeState;
      if (isPrivate && !allowed.has(`did:key:${s.nid}`)) nodeState = 'refused';
      else if (synced) nodeState = 'done';
      else if (eating) nodeState = 'eating';
      else if (!connected) nodeState = 'stalled';
      else if (now() - since < PATIENCE || !s.sync) nodeState = 'waiting';
      else nodeState = 'old';
      if (nodeState === 'done') { delete state.retries[key]; state.confirmed[key] ??= now(); }
      const retry = state.retries[key];
      return {
        nid: s.nid, name: aliases.get(s.nid) ?? `${s.nid.slice(0, 6)}…${s.nid.slice(-4)}`, address: addressOf(s) ?? null,
        state: nodeState, online: connected, lastSeen: state.seen[s.nid] ?? null,
        version: had ? had.slice(0, 7) : null, sent: eating ? up.sent ?? null : null, confirmedAt: state.confirmed[key] ?? null,
        // Radicle asks people not to use private repositories, so the host never sends one by itself.
        retry: isPrivate || nodeState === 'done' || nodeState === 'refused' ? null : { try: (retry?.attempt ?? 0) + 1, at: retry?.at ?? null, stopped: !!retry?.stopped, running: inflight.has(key) },
      };
    }).sort((a, b) => a.name.localeCompare(b.name));
  }

  async function read() {
    const state = await load();
    // A job that ends during this reading may have changed what was read, so it still counts.
    const before = jobs();
    const running = () => [...new Map([...before, ...jobs()].map((j) => [j.id, j])).values()];
    // Keep the last answer, marked old by its time. Nothing is confirmed while the node is away.
    const away = () => (last = { ...last, node: 'unreachable', auto: state.auto, jobs: running() });
    try {
      const id = await request({ command: 'nodeId' });
      if (typeof id !== 'string' || !id.startsWith('z6Mk')) throw new Error('Not a node id.');
      nid = id;
    } catch {
      reachable = false;
      return away();
    }
    if (!reachable || !stopEvents) {
      // The node, or this network, came back: try again at once. Not after a restart of the host.
      if (reachable === false) for (const v of Object.values(state.retries)) if (v.at) v.at = now();
      reachable = true;
      stopEvents?.();
      stopEvents = subscribe(event, () => { stopEvents = null; reachable = false; });
    }
    const repos = [];
    const rids = await repositories();
    if (!rids) return away();
    const working = await unpushed();
    for (const rid of rids) {
      const doc = await identity(rid);
      let nodes = [];
      let known = !!doc;
      try { nodes = await nodesOf(rid, doc, state); } catch { known = false; }
      const project = doc?.payload?.['xyz.radicle.project'];
      repos.push({
        rid, name: project?.name ?? rid.slice(4, 12), known, private: doc?.visibility?.type === 'private',
        mine: (doc?.delegates ?? []).includes(`did:key:${nid}`), leftOut: state.leftOut.includes(rid),
        version: state.versions[rid]?.oid?.slice(0, 7) ?? null, since: state.versions[rid]?.since || null, nodes,
        unpushed: working.filter((w) => w.rid === rid).map((w) => w.name),
      });
    }
    repos.sort((a, b) => a.name.localeCompare(b.name));
    await save();
    return (last = { node: 'running', checkedAt: now(), nid, auto: state.auto, jobs: running(), repos });
  }

  /** The current picture. Callers that arrive together share one reading. */
  function snapshot() {
    pending ??= read().finally(() => { pending = null; });
    return pending;
  }

  function event(e) {
    const up = uploadOf(e);
    if (!up?.rid || !up.remote) return;
    const key = `${up.rid} ${up.remote}`;
    const known = uploads.get(key);
    // A count belongs to one upload: it starts again with the next one and never goes back.
    const same = known && !known.done && now() - known.at < UPLOAD_QUIET ? known.sent : undefined;
    const sent = up.sent === undefined ? same : Math.max(up.sent, same ?? 0);
    uploads.set(key, { at: now(), sent, done: up.kind === 'done' || up.kind === 'error' });
  }

  /** One try for one node: connect if needed, then announce to it. The next status read decides. */
  async function attempt(rid, node) {
    const key = `${rid} ${node.nid}`;
    if (inflight.has(key)) return;
    const state = await load();
    inflight.add(key);
    const entry = (state.retries[key] ??= { attempt: 0, at: null, stopped: false });
    entry.attempt += 1;
    try {
      if (!node.online && node.address) await rad(['node', 'connect', `${node.nid}@${node.address}`]);
      await rad(['sync', rid, '--announce', '--seed', node.nid, '--timeout', '20s']);
    } finally {
      inflight.delete(key);
      if (state.retries[key]) state.retries[key].at = now() + delay(state.retries[key].attempt, random);
      await save();
    }
  }

  const wants = (n) => n.state === 'stalled' || n.state === 'old' || n.state === 'waiting';

  /** Runs the tries that are due. The host calls this; no page has to be open. */
  async function tick() {
    const picture = await snapshot();
    const state = await load();
    if (picture.node !== 'running' || !state.auto) return [];
    const runs = [];
    for (const repo of picture.repos) {
      if (!repo.mine) continue;
      for (const node of repo.nodes.filter((n) => n.retry && wants(n))) {
        const key = `${repo.rid} ${node.nid}`;
        const entry = (state.retries[key] ??= { attempt: 0, at: null, stopped: false });
        if (entry.stopped || inflight.has(key)) continue;
        entry.at ??= now() + delay(entry.attempt, random);
        if (now() >= entry.at) runs.push(attempt(repo.rid, node));
      }
    }
    await save();
    return runs;
  }

  return {
    snapshot, tick, event,
    /** Something was done on this host: look at repositories and working copies afresh. */
    changed() { identities.clear(); copiesOfWork.at = -Infinity; },
    async retryNow(rid, id) {
      const node = last.repos.find((r) => r.rid === rid)?.nodes.find((n) => n.nid === id);
      if (!node || node.state === 'refused') return false;
      const state = await load();
      if (state.retries[`${rid} ${id}`]) state.retries[`${rid} ${id}`].stopped = false;
      void attempt(rid, node);
      return true;
    },
    async setStopped(rid, id, stopped) {
      const state = await load();
      const key = `${rid} ${id}`;
      state.retries[key] = { ...(state.retries[key] ?? { attempt: 0 }), at: null, stopped: !!stopped };
      await save();
    },
    async setAuto(auto) { (await load()).auto = !!auto; await save(); },
    async leaveOut(rid, out) {
      const state = await load();
      state.leftOut = state.leftOut.filter((r) => r !== rid).concat(out ? [rid] : []);
      await save();
    },
    stop() { stopEvents?.(); stopEvents = null; },
  };
}
