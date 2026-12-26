// Sync from GitHub: copies the owner's GitHub repositories to Radicle, one after another, from a
// queue kept on disk (sync-journal.mjs). git and rad run with argument lists, never a shell. The
// GitHub token is sealed on disk, sent to GitHub only in a header set through the environment, and
// never put in an address, on a command line, in a log line or in an answer to the page.
//
// Each repository goes through four steps: fetch (from GitHub into a local copy), init (rad init,
// --private for a private GitHub repository), push (every branch and tag to Radicle) and share
// (public: announce; private: only the allowed nodes, never announced). A step that was running
// when the process stopped is done again in checking mode: a push first compares the refs Radicle
// already has with the local ones and sends nothing when they match.
import { spawn } from 'node:child_process';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { defaultDataDir } from './auth-store.mjs';
import { gitEnv, isRef } from './git-safe.mjs';
import { apiOrigin, cloneAllowed, downloadAsset, hide, listAll, listRepos, webOrigin, whoAmI } from './github-api.mjs';
import { emptyQueue, interrupted, loadQueue, logLine, saveQueue, writeAtomic } from './sync-journal.mjs';
import { FETCH_LIMIT, needsSplit, splitRepository } from './sync-split.mjs';

export const STEPS = ['fetch', 'init', 'push', 'share', 'releases'];
const RAD = process.env.RAD_BIN ?? 'rad';
const DID = /^did:key:z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const NAME = /^[A-Za-z0-9._-]{1,100}$/;
const MAX_ACCOUNTS = 20;
const MAX_REPOS = 10_000;

/** Runs git or rad with an argument list, in the hardened Git environment, plus extra settings. */
export async function defaultExec(cmd, args, { cwd, config = [], timeout = 30 * 60_000 } = {}) {
  if (cmd !== 'git' && cmd !== 'rad') return { ok: false, output: '', error: 'That command is not allowed.' };
  const env = await gitEnv(cwd);
  const base = Number(env.GIT_CONFIG_COUNT || 0);
  config.forEach(([k, v], i) => { env[`GIT_CONFIG_KEY_${base + i}`] = k; env[`GIT_CONFIG_VALUE_${base + i}`] = v; });
  env.GIT_CONFIG_COUNT = String(base + config.length);
  return new Promise((done) => {
    let out = '';
    let err = '';
    let child;
    try { child = spawn(cmd === 'rad' ? RAD : 'git', args, { cwd, env }); }
    catch (e) { done({ ok: false, output: '', error: String(e) }); return; }
    const timer = setTimeout(() => child.kill('SIGKILL'), timeout);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => { if (out.length < 2e6) out += d; });
    child.stderr.on('data', (d) => { if (err.length < 2e5) err += d; });
    child.stdin.end();
    child.on('error', (e) => { clearTimeout(timer); done({ ok: false, output: out, error: e.code === 'ENOENT' ? `${cmd} is not installed on this computer.` : e.message }); });
    child.on('close', (code) => { clearTimeout(timer); done({ ok: code === 0, output: out, error: code === 0 ? undefined : err.trim().split('\n').slice(-3).join(' ') || `${cmd} exited with code ${code}` }); });
  });
}

function sealer(keyFile) {
  async function key() {
    await mkdir(dirname(keyFile), { recursive: true, mode: 0o700 });
    try { await writeFile(keyFile, randomBytes(32), { mode: 0o600, flag: 'wx' }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
    return readFile(keyFile);
  }
  return {
    async seal(text) {
      const iv = randomBytes(12);
      const c = createCipheriv('aes-256-gcm', await key(), iv);
      const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
      return [iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
    },
    async open(sealed) {
      const [iv, tag, data] = String(sealed).split('.').map((p) => Buffer.from(p, 'base64'));
      const d = createDecipheriv('aes-256-gcm', await key(), iv);
      d.setAuthTag(tag);
      return Buffer.concat([d.update(data), d.final()]).toString('utf8');
    },
  };
}

const DEFAULTS = () => ({ accounts: [], settings: { syncPrivate: true, askPrivate: true, allow: [] }, approved: [], synced: {}, repos: [], refreshedAt: 0, refreshError: '' });

/** A folder name for a repository: readable, and unique through a short hash of its id. */
const folderFor = (item) => `${item.owner}__${item.name}__${createHash('sha256').update(item.id).digest('hex').slice(0, 8)}`.replace(/[^A-Za-z0-9._-]/g, '_');

/** "oid ref" pairs of a listing, without peeled tags and HEAD. */
function refsOf(text) {
  const map = new Map();
  for (const line of String(text).split('\n')) {
    const m = /^([0-9a-f]{40,64})\s+(refs\/(heads|tags)\/\S+)$/.exec(line.trim());
    if (m && !m[2].endsWith('^{}')) map.set(m[2], m[1]);
  }
  return map;
}

export function createGithubSync({ dir = defaultDataDir(), fetch: fetchFn = globalThis.fetch, exec = defaultExec, split = splitRepository, limit = FETCH_LIMIT, now = Date.now } = {}) {
  const file = join(dir, 'github-sync.json');
  const queueFile = join(dir, 'github-sync-queue.json');
  const work = join(dir, 'github-sync');
  const sealed = sealer(join(dir, 'github-sync.key'));
  let q = null;
  let loop = null;
  let started = false;

  async function read() {
    try {
      const v = JSON.parse(await readFile(file, 'utf8'));
      const d = DEFAULTS();
      return { ...d, ...v, settings: { ...d.settings, ...(v.settings ?? {}) } };
    } catch (e) {
      if (e.code === 'ENOENT') return DEFAULTS();
      throw new Error('The saved GitHub sync settings cannot be read.');
    }
  }
  // Changes to the settings file happen one after another, so none is lost.
  let chain = Promise.resolve();
  const change = (fn) => {
    const next = chain.then(async () => { const s = await read(); const out = await fn(s); await mkdir(dir, { recursive: true, mode: 0o700 }); await writeAtomic(file, JSON.stringify(s)); return out; });
    chain = next.catch(() => {});
    return next;
  };

  const queue = async () => (q ??= await loadQueue(queueFile));
  const save = async () => saveQueue(queueFile, q);
  const say = (text) => logLine(q, text, now());

  async function tokenFor(item) {
    const s = await read();
    const account = s.accounts.find((a) => a.login === item.account && a.api === item.api);
    if (!account) throw new Error(`The GitHub account ${item.account} was removed. Add it again to sync this repository.`);
    return sealed.open(account.sealed);
  }

  async function run(cmd, args, cwd, options = {}, secret = '') {
    const r = await exec(cmd, args, { cwd, ...options });
    return { ...r, output: hide(r.output ?? '', secret), error: r.error === undefined ? undefined : hide(r.error, secret) };
  }
  const must = async (...a) => { const r = await run(...a); if (!r.ok) throw new Error(r.error || 'The command failed.'); return r; };

  // Where Radicle keeps repositories, and this computer's id, asked once.
  let where = null;
  async function storage() {
    if (where) return where;
    const [path, self] = await Promise.all([run('rad', ['path'], dir), run('rad', ['self', '--nid'], dir)]);
    const home = path.ok ? path.output.trim().split('\n').pop().trim() : '';
    const nid = (/z6Mk[1-9A-HJ-NP-Za-km-z]+/.exec(self.output ?? '') ?? [])[0];
    if (home && nid) where = { home, nid };
    return where;
  }

  /**
   * The branches and tags Radicle lacks or has at another commit, or null when it cannot tell.
   * Radicle's own copy is read straight from its storage, under this computer's namespace.
   */
  async function missingRefs(wd, rid) {
    const at = await storage();
    if (!at || !/^rad:z[1-9A-HJ-NP-Za-km-z]+$/.test(rid)) return null;
    const ns = `refs/namespaces/${at.nid}/`;
    const local = await run('git', ['for-each-ref', '--format=%(objectname) %(refname)', 'refs/heads', 'refs/tags'], wd);
    const remote = await run('git', ['--git-dir', join(at.home, 'storage', rid.slice(4)), 'for-each-ref', '--format=%(objectname) %(refname)', `${ns}refs/heads`, `${ns}refs/tags`], wd);
    if (!local.ok || !remote.ok) return null;
    const mine = refsOf(local.output);
    const theirs = refsOf(remote.output.split('\n').map((l) => l.replace(` ${ns}`, ' ')).join('\n'));
    return { total: mine.size, missing: [...mine].filter(([ref, oid]) => theirs.get(ref) !== oid).map(([ref]) => ref) };
  }

  const STEP = {
    async fetch(item, wd) {
      const token = await tokenFor(item);
      if (!existsSync(join(wd, '.git'))) await must('git', ['init', '-q', '-b', item.defaultBranch, wd], work);
      const header = `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`;
      await must('git', ['fetch', '--prune', '--no-recurse-submodules', '--update-head-ok', item.cloneUrl, '+refs/heads/*:refs/heads/*', '+refs/tags/*:refs/tags/*'], wd, { config: [[`http.${webOrigin(item.api)}/.extraheader`, header], ['credential.helper', '']] }, token);
      if (!(await run('git', ['rev-parse', '--verify', '-q', `refs/heads/${item.defaultBranch}`], wd)).ok) return { stop: 'empty', note: 'The repository has no commits yet.' };
      await must('git', ['reset', '-q', '--hard', `refs/heads/${item.defaultBranch}`], wd);
      const counted = await run('git', ['count-objects', '-v'], wd);
      const kib = (k) => Number((new RegExp(`^${k}: (\\d+)`, 'm').exec(counted.output) ?? [])[1] ?? 0);
      if (counted.ok) item.bytes = (kib('size-pack') + kib('size')) * 1024;
      if (needsSplit(item.bytes, limit)) return splitOrStop(item, wd);
      return { note: 'Fetched from GitHub.' };
    },
    async init(item, wd) {
      const known = await run('rad', ['inspect'], wd);
      const found = /rad:z[1-9A-HJ-NP-Za-km-z]+/.exec(known.output ?? '');
      if (known.ok && found) { item.rid = found[0]; return { note: 'Already a Radicle repository.' }; }
      const desc = item.description.replace(/[\r\n]+/g, ' ').slice(0, 255);
      await must('rad', ['init', '--name', item.name, `--description=${desc}`, '--default-branch', item.defaultBranch, item.private ? '--private' : '--public', '--no-confirm'], wd);
      const after = await run('rad', ['inspect'], wd);
      const rid = /rad:z[1-9A-HJ-NP-Za-km-z]+/.exec(after.output ?? '');
      if (!rid) throw new Error('rad init did not give the repository an id.');
      item.rid = rid[0];
      return { note: item.private ? 'Made a private Radicle repository.' : 'Made a Radicle repository.' };
    },
    async push(item, wd, resumed) {
      const before = await missingRefs(wd, item.rid);
      if (before && !before.missing.length) return { note: resumed ? 'Checked after the stop: Radicle already had every branch and tag, nothing was sent again.' : 'Radicle already had every branch and tag.' };
      if (before) {
        // Only what Radicle lacks is sent, so a push cut off halfway is finished, not repeated.
        for (let i = 0; i < before.missing.length; i += 100) await must('git', ['push', 'rad', ...before.missing.slice(i, i + 100).map((r) => `${r}:${r}`)], wd);
      } else {
        await must('git', ['push', 'rad', '--all'], wd);
        await must('git', ['push', 'rad', '--tags'], wd);
      }
      const after = await missingRefs(wd, item.rid);
      if (after && after.missing.length) throw new Error(`After the push Radicle still lacks ${after.missing.length} branches or tags.`);
      const sent = before ? before.missing.length : 'every';
      return { note: resumed && before ? `Checked after the stop: ${before.total - before.missing.length} of ${before.total} branches and tags were already on Radicle, sent the other ${sent}.` : `Sent ${sent} branches and tags.` };
    },
    async share(item, wd) {
      if (!item.private) {
        const r = await run('rad', ['sync', item.rid, '--announce'], wd);
        return { note: r.ok ? 'Shared with the Radicle network.' : `Saved here. Sharing waits until another computer is reachable (${r.error}).` };
      }
      const { settings } = await read();
      const allow = settings.allow.filter((d) => DID.test(d));
      if (!allow.length) return { note: 'Private. No other computer is allowed yet, so it stays on this one.' };
      const r = await run('rad', ['id', 'update', '--repo', item.rid, '--title', 'Allow the chosen nodes', '--description', 'Set by Sync from GitHub', ...allow.flatMap((d) => ['--allow', d]), '--no-confirm'], wd);
      if (!r.ok && !/no (changes|update)|already/i.test(r.error ?? '')) throw new Error(r.error);
      return { note: `Private. Only ${allow.length} allowed computer${allow.length === 1 ? '' : 's'} can fetch it.` };
    },
    // Radicle has no release files, so they go into an encrypted storage disk of the person's
    // choice, at github-releases/<repository>/<tag>/<file>; files already there are not sent again.
    async releases(item) {
      const { settings } = await read();
      if (!settings.releasesDisk) return { note: 'Release files are switched off.' };
      const disk = await import('./storage-disk.mjs');
      const token = await tokenFor(item);
      const list = await listAll(fetchFn, item.api, token, `/repos/${item.fullName}/releases?per_page=100`);
      let added = 0;
      let kept = 0;
      for (const rel of list) {
        for (const a of rel.assets ?? []) {
          const path = `github-releases/${item.name}/${String(rel.tag_name).replace(/[\\/]/g, '_')}/${String(a.name).replace(/[\\/]/g, '_')}`;
          let have;
          try { have = await disk.storedEntry(settings.releasesDisk, path); } catch (e) { throw new Error(`Unlock the encrypted disk ${settings.releasesDisk} to add release files (${e.message}).`); }
          if (have && have.size === a.size) { kept++; continue; }
          const tmp = join(work, `asset-${process.pid}-${Date.now()}`);
          try {
            await downloadAsset(fetchFn, item.api, token, a.url, async (body) => { const { createWriteStream } = await import('node:fs'); const { Readable } = await import('node:stream'); const { pipeline } = await import('node:stream/promises'); await pipeline(Readable.fromWeb(body), createWriteStream(tmp)); });
            await disk.addFileFromPath(settings.releasesDisk, tmp, path);
            added++;
          } finally { await rm(tmp, { force: true }); }
        }
      }
      return { note: added || kept ? `Release files: ${added} added to ${settings.releasesDisk}, ${kept} already there.` : 'No release files.' };
    },
  };

  async function splitOrStop(item, wd) {
    const { settings } = await read();
    item.split ??= {};
    const r = await split({ fullName: item.fullName, name: item.name, private: item.private, defaultBranch: item.defaultBranch, bytes: item.bytes }, wd, { state: item.split, save, allow: (settings.allow ?? []).filter((d) => DID.test(d)), limit });
    if (r?.fits) return { note: 'Fetched from GitHub.' };
    if (r?.handled) { item.rid = r.rid ?? item.rid; return { stop: 'split', note: `Split into ${r.parts ?? 'several'} parts.` }; }
    return { stop: 'needs-split', note: r?.reason ?? 'Too big for one fetch.' };
  }

  async function runItem(item) {
    const s = await read();
    if (item.private && !s.settings.syncPrivate) { item.state = 'skipped'; item.error = 'Private repositories are switched off in the settings.'; await save(); return; }
    if (item.private && s.settings.askPrivate && !s.approved.includes(item.id)) { item.state = 'needs-approval'; say(`${item.fullName}  waits for your yes (private)`); await save(); return; }
    await mkdir(work, { recursive: true, mode: 0o700 });
    const wd = join(work, folderFor(item));
    item.state = 'running';
    for (const step of item.steps) {
      if (step.state === 'done') continue;
      if (q.paused) { await save(); return; }
      const resumed = step.state === 'started';
      step.state = 'started';
      step.at = now();
      await save(); // written before the step starts
      let r;
      try { r = await STEP[step.name](item, wd, resumed); }
      catch (e) {
        step.state = 'failed';
        item.state = 'failed';
        item.error = String(e.message ?? e).slice(0, 500);
        say(`${item.fullName}  ${step.name} failed`);
        await save();
        return;
      }
      step.state = 'done';
      step.note = r?.note ?? '';
      say(`${item.fullName}  ${step.name}  ${resumed ? 'checked and ' : ''}done`);
      if (r?.stop) {
        item.state = r.stop === 'split' ? 'done' : r.stop;
        item.error = r.stop === 'split' ? '' : r.note;
        await save();
        return;
      }
      await save();
    }
    item.state = 'done';
    await change((x) => { x.synced[item.id] = { rid: item.rid, at: now(), private: item.private }; });
    await save();
  }

  async function runLoop() {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await queue();
    const rad = await exec('rad', ['--version'], { cwd: dir });
    if (!rad.ok) { q.notice = { kind: 'no-rad', at: now() }; await save(); return; }
    for (;;) {
      if (q.paused) return;
      const item = q.items.find((i) => i.state === 'running' || i.state === 'waiting');
      if (!item) { if (q.items.length) say('queue finished'); await save(); return; }
      await runItem(item);
      if (q.stopAfter) { q.stopAfter = false; q.paused = true; say('stopped after one repository, as asked'); await save(); return; }
    }
  }

  function kick() {
    if (!loop) loop = runLoop().catch((e) => console.error(`GitHub sync stopped: ${e.message}`)).finally(() => { loop = null; });
    return loop;
  }

  /** Loads the queue, notes a step that was cut off, and carries on. Called once at start. */
  async function start() {
    if (started) return loop;
    started = true;
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await queue();
    const cut = interrupted(q);
    if (cut) {
      const done = q.items.filter((i) => i.state === 'done').length;
      q.notice = { kind: 'resumed', at: now(), repo: cut.item.fullName, step: cut.step.name, done, total: q.items.length };
      say(`picked up at ${cut.item.fullName} ${cut.step.name}`);
      await save();
    }
    return q.paused ? null : kick();
  }

  const shownItem = (i) => ({ id: i.id, fullName: i.fullName, private: i.private, bytes: i.bytes, state: i.state, rid: i.rid, error: i.error, steps: i.steps });

  async function snapshot() {
    const s = await read();
    await queue();
    return {
      accounts: s.accounts.map((a) => ({ login: a.login, api: a.api, addedAt: a.addedAt })),
      settings: s.settings, approved: s.approved, synced: s.synced, repos: s.repos, refreshedAt: s.refreshedAt, refreshError: s.refreshError,
      limit, running: !!loop,
      queue: { items: q.items.map(shownItem), paused: q.paused, stopAfter: q.stopAfter, startedAt: q.startedAt, savedAt: q.savedAt, notice: q.notice, log: q.log.slice(-60) },
    };
  }

  async function refresh() {
    const s = await read();
    const all = [];
    let error = '';
    for (const a of s.accounts) {
      let token = '';
      try { token = await sealed.open(a.sealed); all.push(...await listRepos(fetchFn, a, token)); }
      catch (e) { error = `${a.login}: ${hide(e.message, token)}`; }
    }
    const seen = new Set();
    const repos = all.filter((r) => !seen.has(r.id) && seen.add(r.id)).slice(0, MAX_REPOS);
    await change((x) => { x.repos = repos; x.refreshedAt = now(); x.refreshError = error; });
  }

  function newItem(r) {
    return { id: r.id, fullName: r.fullName, name: r.name, owner: r.owner, account: r.account, api: r.id.split('#')[0], private: r.private, bytes: r.bytes, defaultBranch: r.defaultBranch, cloneUrl: r.cloneUrl, description: r.description, state: 'waiting', rid: '', error: '', steps: STEPS.map((name) => ({ name, state: 'pending' })) };
  }

  async function begin(ids) {
    if (!Array.isArray(ids) || !ids.length || ids.length > MAX_REPOS) throw new Error('Choose at least one repository.');
    const s = await read();
    await queue();
    const byId = new Map(s.repos.map((r) => [r.id, r]));
    const active = q.items.some((i) => ['waiting', 'running', 'needs-approval'].includes(i.state));
    if (!active) { const fresh = emptyQueue(); fresh.log = q.log; q = fresh; q.startedAt = now(); }
    const inQueue = new Set(q.items.filter((i) => ['waiting', 'running', 'needs-approval'].includes(i.state)).map((i) => i.id));
    let added = 0;
    for (const id of ids) {
      const r = byId.get(id);
      if (!r || inQueue.has(id)) continue;
      const item = newItem(r);
      if (!NAME.test(item.name) || !NAME.test(item.owner) || !isRef(item.defaultBranch)) { item.state = 'failed'; item.error = 'The name or default branch of this repository cannot be used.'; }
      else if (!cloneAllowed(item.cloneUrl, item.api)) { item.state = 'failed'; item.error = 'GitHub gave a clone address on another site, so it was not used.'; }
      q.items.push(item);
      added++;
    }
    q.paused = false;
    say(`queue: ${added} added`);
    await save();
    kick();
    return added;
  }

  async function handle(op) {
    const ok = (value) => ({ ok: true, output: JSON.stringify(value) });
    try {
      switch (op.op) {
        case 'gh-sync-state': return ok(await snapshot());
        case 'gh-sync-account-add': {
          const api = apiOrigin(op.api);
          if (!api) throw new Error('Use https://api.github.com, or the address of your GitHub Enterprise server ending in /api/v3.');
          const token = typeof op.token === 'string' ? op.token.trim() : '';
          if (!/^[\x21-\x7e]{20,255}$/.test(token)) throw new Error('That does not look like a GitHub token. Copy it again from GitHub.');
          let who;
          try { who = await whoAmI(fetchFn, api, token); } catch (e) { throw new Error(hide(e.message, token)); }
          const seal = await sealed.seal(token);
          await change((s) => {
            s.accounts = s.accounts.filter((a) => !(a.login === who.login && a.api === api));
            if (s.accounts.length >= MAX_ACCOUNTS) throw new Error('The account list is full.');
            s.accounts.push({ login: who.login, api, sealed: seal, addedAt: now() });
          });
          await refresh();
          return ok({ login: who.login });
        }
        case 'gh-sync-account-remove':
          await change((s) => { s.accounts = s.accounts.filter((a) => !(a.login === op.login && a.api === op.api)); s.repos = s.repos.filter((r) => !(r.account === op.login && r.id.startsWith(`${op.api}#`))); });
          return ok(await snapshot());
        case 'gh-sync-refresh': await refresh(); return ok(await snapshot());
        case 'gh-sync-settings':
          await change((s) => {
            for (const k of ['syncPrivate', 'askPrivate']) if (typeof op[k] === 'boolean') s.settings[k] = op[k];
            if (Array.isArray(op.allow)) {
              const bad = op.allow.find((d) => !DID.test(d));
              if (bad !== undefined) throw new Error('Each allowed node must be a did:key: id.');
              s.settings.allow = [...new Set(op.allow)].slice(0, 50);
            }
            if (op.releasesDisk === '' || op.releasesDisk === null) delete s.settings.releasesDisk;
            else if (typeof op.releasesDisk === 'string') {
              if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(op.releasesDisk)) throw new Error('That is not an encrypted disk name.');
              s.settings.releasesDisk = op.releasesDisk;
            }
          });
          return ok(await snapshot());
        case 'gh-sync-start': return ok({ added: await begin(op.ids) });
        case 'gh-sync-approve': {
          await queue();
          const item = q.items.find((i) => i.id === op.id && i.state === 'needs-approval');
          if (!item) throw new Error('That repository is not waiting for an answer.');
          if (op.yes === true) { await change((s) => { if (!s.approved.includes(item.id)) s.approved.push(item.id); }); item.state = 'waiting'; say(`${item.fullName}  private sync allowed`); }
          else { item.state = 'skipped'; item.error = 'Left out by you.'; say(`${item.fullName}  left out`); }
          await save();
          kick();
          return ok(await snapshot());
        }
        case 'gh-sync-pause': await queue(); q.paused = true; say('paused'); await save(); return ok(await snapshot());
        case 'gh-sync-resume': await queue(); q.paused = false; q.stopAfter = false; say('carried on'); await save(); kick(); return ok(await snapshot());
        case 'gh-sync-stop-after': await queue(); q.stopAfter = true; await save(); return ok(await snapshot());
        case 'gh-sync-retry': {
          await queue();
          const item = q.items.find((i) => i.id === op.id && ['failed', 'skipped', 'needs-split'].includes(i.state));
          if (!item) throw new Error('There is nothing to try again for that repository.');
          item.state = 'waiting'; item.error = '';
          for (const st of item.steps) if (st.state !== 'done') st.state = 'pending';
          await save(); kick();
          return ok(await snapshot());
        }
        case 'gh-sync-notice-seen': await queue(); q.notice = null; await save(); return ok(await snapshot());
        default: return { ok: false, output: '', error: 'That action is not allowed.' };
      }
    } catch (e) {
      return { ok: false, output: '', error: String(e.message ?? e) };
    }
  }

  return { handle, start, kick, snapshot, idle: () => loop ?? Promise.resolve(), files: { file, queueFile, work } };
}

let shared;
/** The one GitHub sync of this host; starting it resumes a queue that was cut off. */
export function startGithubSync() {
  shared ??= createGithubSync();
  shared.start().catch((e) => console.error(`GitHub sync could not start: ${e.message}`));
  return shared;
}
export const runGithubSync = (op) => startGithubSync().handle(op);
