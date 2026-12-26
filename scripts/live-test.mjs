// Live test: drives every action the app offers against real Radicle nodes, through the same
// /bridge/run and /api endpoints the app uses. Run inside the host container, on an isolated
// network with a second node as the peer. Uses throwaway repositories only.
//
//   APP=http://127.0.0.1:8080 PEER=http://peer:8080 PEER_HOST=peer node scripts/live-test.mjs
import { writeFile, mkdir, readFile, rm } from 'node:fs/promises';
import { randomBytes, createHash } from 'node:crypto';
import { join, normalize } from 'node:path';
import { execFileSync } from 'node:child_process';
import http from 'node:http';

const APP = process.env.APP ?? 'http://127.0.0.1:8080';
const PEER = process.env.PEER ?? '';
const PEER_HOST = process.env.PEER_HOST ?? 'peer';
const WORKSPACE = process.env.WORKSPACE_DIR ?? join(process.env.RAD_HOME ?? '/radicle', 'checkouts');
const OUT = process.env.OUT ?? '/tmp/live-results.json';
const results = [];

// Host sign-in. The test registers the owner of each fresh node and sends the session, the CSRF
// token and the Origin with every action. For a node that already has an owner, set OWNER_PASSWORD.
const OWNER_NAME = process.env.OWNER_NAME ?? 'live-test';
const OWNER_PASSWORD = process.env.OWNER_PASSWORD ?? randomBytes(24).toString('base64url');
const sessions = new Map();

async function signIn(base) {
  const origin = new URL(base).origin;
  const body = JSON.stringify({ username: OWNER_NAME, password: OWNER_PASSWORD });
  const send = (path) => fetch(`${base}${path}`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body });
  let r = await send('/auth/register');
  if (r.status === 409) r = await send('/auth/login');
  if (!r.ok) throw new Error(`Could not sign in to ${base}: HTTP ${r.status} ${await r.text()}`);
  const { csrf } = await r.json();
  sessions.set(base, { origin, cookie: r.headers.get('set-cookie').split(';')[0], 'x-csrf-token': csrf });
}

async function bridge(base, op) {
  const r = await fetch(`${base}/bridge/run`, { method: 'POST', headers: { ...sessions.get(base), 'content-type': 'application/json' }, body: JSON.stringify(op) });
  try { return await r.json(); } catch { return { ok: false, output: '', error: `HTTP ${r.status}` }; }
}
async function api(base, path) {
  const r = await fetch(`${base}/api/v1${path}`, { headers: { cookie: sessions.get(base)?.cookie ?? '' } });
  let body; try { body = await r.json(); } catch { body = null; }
  return { ok: r.ok, status: r.status, body };
}
const short = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);

/** Runs one action and records it under a feature id. `check` can look at the output. */
async function step(feature, label, fn, check = () => true) {
  let r;
  try { r = await fn(); } catch (e) { r = { ok: false, output: '', error: String(e) }; }
  let ok = !!r?.ok;
  let why = r?.error;
  if (ok) {
    try { const c = check(r); if (c !== true) { ok = false; why = typeof c === 'string' ? c : 'unexpected output'; } }
    catch (e) { ok = false; why = String(e); }
  }
  results.push({ feature, label, ok, output: short(r?.output ?? JSON.stringify(r?.body ?? '')), error: ok ? '' : short(why) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${feature.padEnd(20)} ${label}\n      ${ok ? short(r?.output ?? JSON.stringify(r?.body ?? '')).slice(0, 160) : short(why)}`);
  return r;
}
const b = (op) => () => bridge(APP, op);
const p = (op) => () => bridge(PEER, op);
const has = (re) => (r) => (re.test(r.output ?? '') ? true : `output did not match ${re}`);

// Who holds a copy, told in three phases because the second node is stopped from outside between
// them: COPIES_PHASE=copied (only here, then on the second node), older (after a new push while the
// second node is stopped) and caught-up (the second node is back). The app and its page read the
// same answer, so these are the facts the switch-off answer and the questions are worked out from.
const COPIES = 'copies-demo';

async function copyFacts(rid) {
  const r = await bridge(APP, { op: 'copies' });
  const picture = JSON.parse(r.output || '{}');
  return { r, repo: picture.repos?.find((x) => x.rid === rid) };
}
/** Asks until the facts fit, as the open page does. */
async function copyStep(label, rid, fits, seconds = 120) {
  await step('copies', label, async () => {
    const until = Date.now() + seconds * 1000;
    let seen;
    do {
      seen = await copyFacts(rid);
      if (seen.repo && fits(seen.repo)) return { ok: true, output: JSON.stringify(seen.repo) };
      await new Promise((r) => setTimeout(r, 3000));
    } while (Date.now() < until);
    return { ok: false, output: '', error: `still ${JSON.stringify(seen.repo ?? seen.r)}` };
  });
}

async function copiesPhase(phase) {
  await signIn(APP);
  const workspaces = async () => JSON.parse((await bridge(APP, { op: 'git-workspaces' })).output || '[]');
  const commit = async (file, text) => {
    await writeFile(join(WORKSPACE, COPIES, file), text);
    await bridge(APP, { op: 'git-stage', dir: COPIES, files: [file] });
    await bridge(APP, { op: 'git-commit', dir: COPIES, message: `Add ${file}` });
  };
  if (phase === 'copied') {
    await signIn(PEER);
    await bridge(APP, { op: 'git-init', name: COPIES });
    await commit('README.md', '# Copies\n');
    await step('copies', 'a new repository', b({ op: 'git-rad-init', dir: COPIES, name: COPIES, description: '', branch: 'main' }), has(/rad:z/));
  }
  const rid = (await workspaces()).find((w) => w.name === COPIES)?.rid;
  if (!rid) { results.push({ feature: 'copies', label: 'find the repository', ok: false, output: '', error: 'no repository id' }); return finish(); }
  const newest = (repo) => repo.nodes.some((n) => n.state === 'done' && n.online);
  if (phase === 'copied') {
    await copyStep('only on this host', rid, (repo) => repo.mine && repo.nodes.every((n) => n.state !== 'done'));
    const peerNid = ((await bridge(PEER, { op: 'self' })).output.match(/z6Mk\w+/) ?? [''])[0];
    await step('copies', 'connect to the second node', b({ op: 'node-connect', address: `${peerNid}@${PEER_HOST}:8776` }));
    await step('copies', 'second node: seed', p({ op: 'seed', rid }));
    await step('copies', 'second node: fetch', p({ op: 'sync', rid, mode: 'fetch' }));
    await bridge(APP, { op: 'sync', rid, mode: 'announce' });
    await copyStep('copied to the second node', rid, newest);
  } else if (phase === 'older') {
    await commit('second.txt', 'two\n');
    await step('copies', 'push a new version', b({ op: 'git-push', dir: COPIES, remote: 'rad', branch: 'main' }));
    await copyStep('older on the stopped node', rid, (repo) => !newest(repo) && repo.nodes.some((n) => !n.online && n.version && n.version !== repo.version && n.retry));
  } else {
    // Nothing is pressed here: the host has to find the node again and send the new version itself.
    await copyStep('up to date again without a press', rid, newest, 300);
  }
  await finish();
}

// Sync from GitHub, against a stand-in for GitHub served on this computer: its REST API answers
// for one made-up account, and two throwaway repositories are served over Git's plain HTTP
// protocol. No real GitHub account or repository is ever touched.
async function fakeGithub(token) {
  const root = '/tmp/fake-github';
  await rm(root, { recursive: true, force: true });
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=Live Test', '-c', 'user.email=live@example.invalid', '-c', 'init.defaultBranch=main', ...args], { cwd, stdio: 'pipe' }).toString();
  const made = [];
  for (const [name, priv] of [['sync-public', false], ['sync-private', true]]) {
    const src = join(root, 'src', name);
    await mkdir(src, { recursive: true });
    git(src, 'init', '-q');
    await writeFile(join(src, 'README.md'), `# ${name}\n\nThrowaway repository for the live test.\n`);
    git(src, 'add', 'README.md');
    git(src, 'commit', '-q', '-m', 'First commit');
    git(src, 'tag', '-a', 'v1.0', '-m', 'First release');
    git(src, 'checkout', '-q', '-b', 'feature');
    await writeFile(join(src, 'feature.txt'), 'feature\n');
    git(src, 'add', 'feature.txt');
    git(src, 'commit', '-q', '-m', 'A feature');
    git(src, 'checkout', '-q', 'main');
    const bare = join(root, 'live-org', `${name}.git`);
    git(root, 'clone', '-q', '--bare', src, bare);
    git(bare, 'repack', '-a', '-d', '-q');
    git(bare, 'update-server-info');
    made.push({ name, priv });
  }
  const headerOk = (req) => { const [scheme, value] = String(req.headers.authorization ?? '').split(' '); return (/^bearer$/i.test(scheme) && value === token) || (/^basic$/i.test(scheme) && value === Buffer.from(`x-access-token:${token}`).toString('base64')); };
  const seen = { gitWithToken: 0, gitWithout: 0 };
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const base = `http://127.0.0.1:${server.address().port}`;
    if (url.pathname === '/user') return headerOk(req) ? res.end(JSON.stringify({ login: 'live-octo' })) : (res.statusCode = 401, res.end('{}'));
    if (url.pathname === '/user/repos') {
      if (!headerOk(req)) { res.statusCode = 401; return res.end('{}'); }
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify(made.map((m, i) => ({ id: 9000 + i, name: m.name, full_name: `live-org/${m.name}`, owner: { login: 'live-org', type: 'Organization' }, description: 'Live test', language: 'Markdown', size: 1, stargazers_count: 0, private: m.priv, visibility: m.priv ? 'private' : 'public', fork: false, archived: false, is_template: false, topics: ['live'], pushed_at: new Date().toISOString(), default_branch: 'main', clone_url: `${base}/live-org/${m.name}.git`, html_url: `${base}/live-org/${m.name}` }))));
    }
    // Git's plain HTTP protocol: the files of the bare repository, read as they are.
    if (headerOk(req)) seen.gitWithToken++; else { seen.gitWithout++; res.statusCode = 401; res.setHeader('www-authenticate', 'Basic realm="x"'); return res.end(); }
    const file = normalize(join(root, decodeURIComponent(url.pathname)));
    if (!file.startsWith(`${root}/live-org/`)) { res.statusCode = 404; return res.end(); }
    try { res.end(await readFile(file)); } catch { res.statusCode = 404; res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, api: `http://127.0.0.1:${server.address().port}`, seen };
}

/** Asks for the sync state until `fits` says yes. */
async function syncUntil(label, fits, seconds = 180) {
  return step('github-sync', label, async () => {
    const until = Date.now() + seconds * 1000;
    let state;
    do {
      const r = await bridge(APP, { op: 'gh-sync-state' });
      state = JSON.parse(r.output || '{}');
      if (fits(state)) return { ok: true, output: JSON.stringify(state.queue?.items?.map((i) => [i.fullName, i.state, i.error])) };
      await new Promise((r) => setTimeout(r, 2000));
    } while (Date.now() < until);
    return { ok: false, output: '', error: `still ${JSON.stringify({ items: state?.queue?.items?.map((i) => [i.fullName, i.state, i.error, i.steps?.map((st) => `${st.name}:${st.state}`)]), notice: state?.queue?.notice })}` };
  });
}

// rad inspect --identity: a private repository says "visibility": { "type": "private", ... }.
const PRIVATE_DOC = /"visibility"\s*:\s*(\{\s*"type"\s*:\s*)?"private"/;

async function githubSync() {
  const token = `ghp_live${randomBytes(16).toString('hex')}`;
  const gh = await fakeGithub(token);
  try {
    await step('github-sync', 'a wrong token is refused', async () => { const r = await bridge(APP, { op: 'gh-sync-account-add', token: 'ghp_wrongwrongwrongwrongwrong0000', api: gh.api }); return { ok: !r.ok && !String(r.error).includes('wrong'), output: r.error }; });
    await step('github-sync', 'add the stand-in GitHub account', b({ op: 'gh-sync-account-add', token, api: gh.api }), has(/live-octo/));
    const listed = await step('github-sync', 'list its repositories', b({ op: 'gh-sync-state' }), (r) => { const s = JSON.parse(r.output); return s.repos.length === 2 && !r.output.includes(token) ? true : 'wrong list, or the token was sent back'; });
    const repos = JSON.parse(listed.output || '{"repos":[]}').repos;
    await step('github-sync', 'ask before private ones', b({ op: 'gh-sync-settings', syncPrivate: true, askPrivate: true }));
    await step('github-sync', 'start the sync', b({ op: 'gh-sync-start', ids: repos.map((r) => r.id) }), has(/"added":2/));
    const pub = repos.find((r) => !r.private)?.id;
    const priv = repos.find((r) => r.private)?.id;
    await syncUntil('the public one is synced, the private one waits for a yes', (s) => s.queue?.items?.find((i) => i.id === pub)?.state === 'done' && s.queue.items.find((i) => i.id === priv)?.state === 'needs-approval');
    await step('github-sync', 'say yes to the private one', b({ op: 'gh-sync-approve', id: priv, yes: true }));
    const done = await syncUntil('both are synced', (s) => s.queue?.items?.every((i) => i.state === 'done'));
    const items = JSON.parse((await bridge(APP, { op: 'gh-sync-state' })).output || '{}').queue?.items ?? [];
    const ridOf = (id) => items.find((i) => i.id === id)?.rid;
    if (done.ok && ridOf(pub)) {
      await step('github-sync', 'the public one has every branch and tag', b({ op: 'inspect', rid: ridOf(pub), what: 'refs' }), (r) => (/heads[\s\S]*\bfeature\b/.test(r.output) && /tags[\s\S]*v1\.0/.test(r.output) ? true : 'a branch or tag is missing'));
      await step('github-sync', 'the public one is public', b({ op: 'inspect', rid: ridOf(pub), what: 'identity' }), (r) => (PRIVATE_DOC.test(r.output) ? 'it is private' : true));
      await step('github-sync', 'the private one is private', b({ op: 'inspect', rid: ridOf(priv), what: 'identity' }), has(PRIVATE_DOC));
    }
    await step('github-sync', 'git sent the token as a header', async () => ({ ok: gh.seen.gitWithToken > 0, output: JSON.stringify(gh.seen) }));
    await step('github-sync', 'a second sync finds nothing new to send', async () => {
      await bridge(APP, { op: 'gh-sync-start', ids: [pub] });
      const until = Date.now() + 120_000;
      for (;;) {
        const s = JSON.parse((await bridge(APP, { op: 'gh-sync-state' })).output || '{}');
        const item = s.queue?.items?.find((i) => i.id === pub);
        if (item?.state === 'done') return { ok: /already had every branch and tag/.test(item.steps.find((st) => st.name === 'push')?.note ?? ''), output: item.steps.map((st) => st.note).join(' | ') };
        if (Date.now() > until || item?.state === 'failed') return { ok: false, output: '', error: JSON.stringify(item) };
        await new Promise((r) => setTimeout(r, 2000));
      }
    });
    await step('github-sync', 'remove the account', b({ op: 'gh-sync-account-remove', login: 'live-octo', api: gh.api }), (r) => (JSON.parse(r.output).accounts.length === 0 ? true : 'still listed'));
  } finally {
    gh.server.close();
  }
}

async function main() {
  if (process.env.COPIES_PHASE) return copiesPhase(process.env.COPIES_PHASE);
  if (process.env.LIVE_ONLY === 'ci') return radicleCi();
  if (process.env.LIVE_ONLY === 'storage') return storageLive();
  await signIn(APP);
  if (PEER) await signIn(PEER);
  const anonymous = await fetch(`${APP}/bridge/run`, { method: 'POST', headers: { origin: new URL(APP).origin, 'content-type': 'application/json' }, body: '{"op":"status"}' });
  await step('host-sign-in', 'actions are refused without a session', async () => ({ ok: anonymous.status === 401, output: `HTTP ${anonymous.status}` }));
  // Identity and node basics.
  const self = await step('rad-self', 'rad self', b({ op: 'self' }), has(/did:key:z6Mk/));
  const did = (self.output.match(/did:key:z6Mk\w+/) ?? [''])[0];
  const nid = did.replace('did:key:', '');
  await step('rad-config', 'rad config', b({ op: 'config' }), has(/"node"|alias/));
  await step('rad-path', 'rad path', b({ op: 'path' }), has(/\//));
  await step('rad-node-lifecycle', 'rad node status', b({ op: 'status' }), has(/running|Node/i));
  await step('rad-node-config', 'rad node config', b({ op: 'node-config' }));
  await step('rad-node-routing', 'rad node routing', b({ op: 'node-routing' }));
  await step('rad-node-sessions', 'rad node sessions', b({ op: 'node-sessions' }));
  await step('rad-node-logs', 'rad node logs', b({ op: 'node-logs' }));
  await step('rad-node-events', 'rad node events (2 s)', b({ op: 'node-events', seconds: 2 }));
  await step('rad-inbox', 'rad inbox list', b({ op: 'inbox' }));
  // People pages: configuration editing and policy lists. The full text is printed so the parsers can be checked.
  const full = (r) => { console.log(r.output); return true; };
  await step('rad-config', 'rad config set', b({ op: 'config-set', key: 'node.log', value: '"INFO"' }));
  await step('rad-follow', 'rad follow (list)', b({ op: 'follow-list' }), full);
  await step('httpd-node', 'GET /node', () => api(APP, '/node'), (r) => (r.body?.id ? true : 'no node id'));

  // Peer node.
  let peerNid = '';
  if (PEER) {
    const ps = await step('rad-self', 'peer: rad self', () => bridge(PEER, { op: 'self' }), has(/did:key:z6Mk/));
    peerNid = (ps.output.match(/z6Mk\w+/) ?? [''])[0];
    await step('rad-node-connect', 'connect to peer', b({ op: 'node-connect', address: `${peerNid}@${PEER_HOST}:8776` }));
    await step('rad-node-sessions', 'sessions show the peer', b({ op: 'node-sessions' }), (r) => (r.output.includes(peerNid.slice(0, 12)) ? true : 'peer not in sessions'));
    await step('rad-follow', 'follow peer', b({ op: 'follow', nid: peerNid, alias: 'peer' }));
  }

  // A new repository from the Git page.
  const name = `live-${Date.now().toString(36)}`;
  await step('git-status-stage', 'git init (new repository)', b({ op: 'git-init', name }));
  const dir = name;
  await mkdir(join(WORKSPACE, dir, 'docs'), { recursive: true });
  await writeFile(join(WORKSPACE, dir, 'README.md'), '# Live test\n\nThrowaway repository.\n');
  await writeFile(join(WORKSPACE, dir, 'docs', 'notes.txt'), 'one\ntwo\n');
  await step('git-status-stage', 'git status shows new files', b({ op: 'git-status', dir }), has(/README\.md/));
  await step('git-status-stage', 'stage', b({ op: 'git-stage', dir, files: ['README.md', 'docs/notes.txt'] }));
  await step('git-status-stage', 'unstage and stage again', async () => { await bridge(APP, { op: 'git-unstage', dir, files: ['docs/notes.txt'] }); return bridge(APP, { op: 'git-stage', dir, files: ['docs/notes.txt'] }); });
  await step('git-commit', 'commit', b({ op: 'git-commit', dir, message: 'First commit' }));
  await writeFile(join(WORKSPACE, dir, 'docs', 'notes.txt'), 'one\ntwo\nthree\n');
  await bridge(APP, { op: 'git-stage', dir, files: ['docs/notes.txt'] });
  await step('git-commit', 'amend', b({ op: 'git-commit', dir, message: 'First commit, amended', amend: true }));
  await step('rad-init', 'rad init (public)', b({ op: 'git-rad-init', dir, name, description: 'Live test', branch: 'main' }), has(/rad:z/));
  const ws = await step('git-checkout', 'list working copies', b({ op: 'git-workspaces' }), (r) => (JSON.parse(r.output).some((w) => w.name === dir && w.rid) ? true : 'no rid for the new repository'));
  const rid = (JSON.parse(ws.output || '[]').find((w) => w.name === dir) ?? {}).rid;
  if (!rid) { await finish(); return; }

  // Reading it back through radicle-httpd.
  await step('repo-list', 'GET /repos?show=all', () => api(APP, '/repos?show=all&perPage=500'), (r) => (JSON.stringify(r.body).includes(rid) ? true : 'repository not listed'));
  await step('repo-overview', 'GET /repos/:rid', () => api(APP, `/repos/${rid}`));
  await step('source-browse', 'GET tree', async () => { const c = await api(APP, `/repos/${rid}/commits`); const sha = c.body?.[0]?.id ?? c.body?.commits?.[0]?.commit?.id; return api(APP, `/repos/${rid}/tree/${sha}/`); });
  await step('commits', 'GET commits', () => api(APP, `/repos/${rid}/commits`));
  await step('rad-inspect', 'rad inspect', b({ op: 'inspect', rid }), has(/rad:z/));
  for (const what of ['identity', 'refs', 'delegates', 'policy', 'payload', 'history']) await step('rad-inspect', `rad inspect --${what}`, b({ op: 'inspect', rid, what }));
  await step('rad-id', 'rad id list', b({ op: 'id-list', rid }));
  // People pages: identity revisions, seeding policies and scope.
  await step('rad-seed', 'rad seed (list)', b({ op: 'seed-list' }), full);
  await step('rad-seed', 'seed scope followed', b({ op: 'seed-policy', rid, scope: 'followed' }));
  await step('rad-seed', 'seed scope all', b({ op: 'seed-policy', rid, scope: 'all' }));
  await step('rad-id', 'id update', b({ op: 'id-update', rid, title: 'Change the description', description: 'From the live test.', projectDescription: 'Live test, revised' }), full);
  const revisions = await step('rad-id', 'id list after update', b({ op: 'id-list', rid }), full);
  const rev = (revisions.output?.match(/\b[0-9a-f]{7,40}\b/) ?? [''])[0];
  if (rev) await step('rad-id', 'id show', b({ op: 'id-show', rid, rev }), full);
  await step('rad-ls', 'rad ls', b({ op: 'ls' }), (r) => (r.output.includes(rid.slice(4, 14)) || r.output.includes(name) ? true : 'repository not in rad ls'));
  await step('rad-seed', 'unseed', b({ op: 'unseed', rid }));
  await step('rad-seed', 'seed again', b({ op: 'seed', rid }));
  await step('seeding-policy', 'seed with scope followed', b({ op: 'seed', rid, scope: 'followed', noFetch: true }));
  await step('seeding-policy', 'set the default policy', b({ op: 'seeding-default', policy: 'block' }));
  await step('seeding-policy', 'set the default scope', b({ op: 'seeding-scope', scope: 'followed' }));
  await step('seeding-policy', 'policy shows in config', b({ op: 'config' }), has(/seedingPolicy|"block"/));
  await step('rad-auth', 'refuses to replace an existing identity', async () => { const r = await bridge(APP, { op: 'auth', alias: 'again' }); return { ok: !r.ok && /already/.test(r.error ?? ''), output: r.error }; });
  await step('rad-sync', 'sync status', b({ op: 'sync-status', rid }));
  await step('rad-sync', 'sync announce', b({ op: 'sync', rid, mode: 'announce' }));
  await step('rad-remote', 'rad remote list', b({ op: 'git-rad-remote-list', dir }));

  // Git page actions.
  await step('git-branches', 'create branch', b({ op: 'git-branch-create', dir, name: 'feature' }));
  await writeFile(join(WORKSPACE, dir, 'feature.txt'), 'feature\n');
  await bridge(APP, { op: 'git-stage', dir, files: ['feature.txt'] });
  await step('git-commit', 'commit on branch', b({ op: 'git-commit', dir, message: 'Add feature' }));
  await step('patch-open', 'push a patch', b({ op: 'git-push-patch', dir }));
  await step('rad-cob', 'cob list (patches)', b({ op: 'cob-list', rid, type: 'xyz.radicle.patch' }));
  await step('git-branches', 'list branches', b({ op: 'git-branches', dir }), has(/feature/));
  await step('git-branches', 'switch to main', b({ op: 'git-switch', dir, name: 'main' }));
  await step('git-branches', 'create and delete a branch', async () => { await bridge(APP, { op: 'git-branch-create', dir, name: 'tmp' }); await bridge(APP, { op: 'git-switch', dir, name: 'main' }); return bridge(APP, { op: 'git-branch-delete', dir, name: 'tmp' }); });
  await step('git-graph', 'log', b({ op: 'git-log', dir }), has(/Add feature/));
  const log = await bridge(APP, { op: 'git-log', dir });
  const firstOid = (log.output.trim().split('\n').pop() ?? '').split('\x1f')[0];
  const featOid = log.output.split('\n').find((l) => l.includes('Add feature'))?.split('\x1f')[0];
  // On a scratch branch, so main does not pick up the patch commit before the patch tests.
  await bridge(APP, { op: 'git-branch-create', dir, name: 'scratch' });
  await step('git-cherry-revert', 'cherry-pick', b({ op: 'git-cherry-pick', dir, oid: featOid }));
  await step('git-cherry-revert', 'revert', b({ op: 'git-revert', dir, oid: featOid }));
  await bridge(APP, { op: 'git-switch', dir, name: 'main' });
  await step('git-blame', 'blame', b({ op: 'git-blame', dir, file: 'docs/notes.txt' }), has(/three/));
  await step('git-compare', 'diff between commits', b({ op: 'git-diff', dir, from: firstOid, to: featOid }), has(/feature/));
  await step('git-compare', 'show a commit', b({ op: 'git-show', dir, oid: featOid }));
  await step('git-tags', 'create tag', b({ op: 'git-tag-create', dir, name: 'v0.1', message: 'First' }));
  await step('git-tags', 'list tags', b({ op: 'git-tags', dir }), has(/v0\.1/));
  await step('git-tags', 'delete tag', b({ op: 'git-tag-delete', dir, name: 'v0.1' }));
  await writeFile(join(WORKSPACE, dir, 'wip.txt'), 'wip\n');
  await step('git-stash', 'stash push', b({ op: 'git-stash-push', dir, message: 'wip' }));
  await step('git-stash', 'stash list', b({ op: 'git-stash-list', dir }), has(/wip/));
  await step('git-stash', 'stash pop', b({ op: 'git-stash-pop', dir }));
  await step('git-worktrees', 'add worktree', b({ op: 'git-worktree-add', dir, name: `${name}-wt`, branch: 'feature' }));
  await step('git-worktrees', 'list worktrees', b({ op: 'git-worktrees', dir }), has(/feature/));
  await step('git-submodules', 'submodule status', b({ op: 'git-submodules', dir }));
  await step('git-push-pull', 'remotes', b({ op: 'git-remotes', dir }), has(/rad/));
  await step('git-push-pull', 'push main to rad', b({ op: 'git-push', dir, remote: 'rad', branch: 'main' }));
  await step('git-push-pull', 'fetch', b({ op: 'git-fetch', dir }));
  await step('git-push-pull', 'pull', b({ op: 'git-pull', dir }));

  // Git page: single-file diffs, line staging, state, history tools and remotes.
  await writeFile(join(WORKSPACE, dir, 'docs', 'notes.txt'), 'one\ntwo changed\nthree\n');
  const changed = await step('git-status-stage', 'diff of one file', b({ op: 'git-diff-file', dir, file: 'docs/notes.txt', area: 'unstaged' }), has(/two changed/));
  const hunk = changed.output.slice(changed.output.indexOf('@@')).replace(/\n$/, '');
  await step('git-status-stage', 'stage one hunk', b({ op: 'git-apply-lines', dir, file: 'docs/notes.txt', action: 'stage', hunk: 0, lines: null, expect: hunk }));
  await step('git-status-stage', 'state of the working copy', b({ op: 'git-state', dir }), has(/"operation":null/));
  await step('git-stash', 'stash what was staged', b({ op: 'git-stash-push', dir, message: 'staged notes' }));
  await step('git-stash', 'preview a stash', b({ op: 'git-stash-show', dir, ref: 'stash@{0}' }), has(/two changed/));
  await step('git-stash', 'drop a stash', b({ op: 'git-stash-drop', dir, ref: 'stash@{0}' }));
  await step('git-graph', 'reflog', b({ op: 'git-reflog', dir }), has(/HEAD@/));
  await step('git-worktrees', 'remove worktree', b({ op: 'git-worktree-remove', dir, name: `${name}-wt` }));
  await step('git-push-pull', 'add and remove a remote', async () => { const added = await bridge(APP, { op: 'git-remote-add', dir, name: 'extra', url: 'https://example.invalid/x.git' }); return added.ok ? bridge(APP, { op: 'git-remote-remove', dir, name: 'extra' }) : added; });

  // Cheap LFS.
  await writeFile(join(WORKSPACE, dir, 'big.bin'), Buffer.alloc(256 * 1024, 7));
  await step('cheap-lfs', 'pin a large file', b({ op: 'lfs-pin', dir, file: 'big.bin' }));
  await step('cheap-lfs', 'list pinned files', b({ op: 'lfs-list', dir }), has(/big\.bin/));
  await step('cheap-lfs', 'restore with checksum', b({ op: 'lfs-materialize', dir, file: 'big.bin' }));

  // Issues.
  const opened = await step('issue-open', 'open issue', b({ op: 'issue-open', rid, title: 'Live test issue', description: 'Opened by the live test.', labels: ['test'] }));
  const issues = await api(APP, `/repos/${rid}/issues?state=open`);
  const issue = issues.body?.[0]?.id ?? (opened.output.match(/[0-9a-f]{40}/) ?? [''])[0];
  await step('issue-list', 'GET issues', () => api(APP, `/repos/${rid}/issues?state=open`), (r) => (Array.isArray(r.body) && r.body.length ? true : 'no issues listed'));
  if (issue) {
    await step('issue-comment', 'comment', b({ op: 'issue-comment', rid, id: issue, body: 'A comment.' }));
    await step('issue-react', 'react', b({ op: 'issue-react', rid, id: issue, emoji: '🎉' }));
    await step('issue-label', 'add and remove label', b({ op: 'issue-label', rid, id: issue, add: ['bug'], remove: ['test'] }));
    await step('issue-assign', 'assign self', b({ op: 'issue-assign', rid, id: issue, add: [did] }));
    const cm = (await api(APP, `/repos/${rid}/issues/${issue}`)).body?.discussion?.[1]?.id;
    if (cm) await step('issue-edit', 'edit a comment', b({ op: 'issue-comment-edit', rid, id: issue, comment: cm, body: 'An edited comment.' }));
    await step('issue-edit', 'edit', b({ op: 'issue-edit', rid, id: issue, title: 'Live test issue (edited)', description: 'Edited.' }));
    await step('issue-state', 'close', b({ op: 'issue-state', rid, id: issue, state: 'closed' }));
    await step('issue-state', 'reopen', b({ op: 'issue-state', rid, id: issue, state: 'open' }));
    // Repository pages: close as solved, reply with text that starts with a dash, remove an assignee.
    await step('issue-state', 'close as solved', b({ op: 'issue-state', rid, id: issue, state: 'closed', reason: 'solved' }));
    await step('issue-state', 'shows as solved', () => api(APP, `/repos/${rid}/issues/${issue}`), (r) => (r.body?.state?.reason === 'solved' ? true : `state: ${JSON.stringify(r.body?.state)}`));
    await bridge(APP, { op: 'issue-state', rid, id: issue, state: 'open' });
    if (cm) await step('issue-comment', 'reply starting with a dash', b({ op: 'issue-comment', rid, id: issue, body: '- a list reply', replyTo: cm }));
    await step('issue-assign', 'unassign self', b({ op: 'issue-assign', rid, id: issue, remove: [did] }));
    await step('issue-view', 'GET issue', () => api(APP, `/repos/${rid}/issues/${issue}`), (r) => (r.body?.title?.includes('edited') ? true : 'edit not visible'));
  }
  const second = await bridge(APP, { op: 'issue-open', rid, title: 'Delete me', description: '' });
  const secondId = ((await api(APP, `/repos/${rid}/issues?state=open`)).body ?? []).find((i) => i.title === 'Delete me')?.id ?? (second.output?.match(/[0-9a-f]{40}/) ?? [''])[0];
  if (secondId) await step('issue-delete', 'delete', b({ op: 'issue-delete', rid, id: secondId }));

  // Patches.
  const cobs = await bridge(APP, { op: 'cob-list', rid, type: 'xyz.radicle.patch' });
  const cobId = (cobs.output.match(/[0-9a-f]{40}/) ?? [''])[0];
  await step('patch-list', 'GET patches (no filter)', () => api(APP, `/repos/${rid}/patches`), () => true);
  if (cobId) await step('patch-view', 'GET patch by cob id', () => api(APP, `/repos/${rid}/patches/${cobId}`), () => true);
  // Same as the app: the httpd list first, then the node's own patch ids.
  const patches = await step('patch-list', 'list open patches', async () => {
    const l = await api(APP, `/repos/${rid}/patches?state=open`);
    if (Array.isArray(l.body) && l.body.length) return l;
    const ids = [...new Set((await bridge(APP, { op: 'cob-list', rid, type: 'xyz.radicle.patch' })).output.match(/\b[0-9a-f]{40}\b/g) ?? [])];
    const every = (await Promise.all(ids.map(async (id) => (await api(APP, `/repos/${rid}/patches/${id}`)).body)));
    const body = every.filter((x) => x?.state?.status === 'open');
    return { ok: true, body, states: every.map((x) => JSON.stringify(x?.state)) };
  }, (r) => (Array.isArray(r.body) && r.body.length ? true : `no open patches; states: ${r.states?.join(', ')}`));
  const patch = patches.body?.[0];
  if (patch) {
    const id = patch.id;
    const rev = patch.revisions?.[patch.revisions.length - 1]?.id;
    await step('patch-view', 'GET patch', () => api(APP, `/repos/${rid}/patches/${id}`));
    await step('patch-diff', 'GET diff of revision', () => api(APP, `/repos/${rid}/diff/${patch.revisions?.[0]?.base}/${patch.revisions?.[0]?.oid}`));
    await step('patch-comment', 'comment', b({ op: 'patch-comment', rid, id, body: 'Looks fine.' }));
    await step('patch-review', 'accept', b({ op: 'patch-review', rid, id, verdict: 'accept', summary: 'LGTM' }));
    await step('patch-label-assign', 'label', b({ op: 'patch-label', rid, id, add: ['test'] }));
    await step('patch-archive', 'mark draft', b({ op: 'patch-ready', rid, id, undo: true }));
    await step('patch-archive', 'mark ready', b({ op: 'patch-ready', rid, id }));
    await step('patch-archive', 'archive', b({ op: 'patch-archive', rid, id }));
    await step('patch-archive', 'unarchive', b({ op: 'patch-archive', rid, id, undo: true }));
    await step('patch-edit-redact', 'edit message', b({ op: 'patch-edit', rid, id, message: 'Add feature\n\nEdited by the live test.' }));
    // Repository pages: comments on a revision, their edit, reaction and redaction, and a removed label.
    await step('patch-review', 'reject a chosen revision without a message', b({ op: 'patch-review', rid, id, revision: rev, verdict: 'reject', summary: '' }));
    const note = ((await api(APP, `/repos/${rid}/patches/${id}`)).body?.revisions?.[0]?.discussions ?? [])[0]?.id;
    if (note) {
      await step('patch-comment', 'reply', b({ op: 'patch-comment', rid, id, revision: rev, body: 'A reply.', replyTo: note }));
      await step('patch-comment', 'edit', b({ op: 'patch-comment', rid, id, revision: rev, body: 'Looks fine, edited.', edit: note }));
      await step('patch-comment', 'react', b({ op: 'patch-comment-react', rid, id, revision: rev, comment: note, emoji: '🎉' }));
      await step('patch-comment', 'take the reaction back', b({ op: 'patch-comment-react', rid, id, revision: rev, comment: note, emoji: '🎉', undo: true }));
      await step('patch-comment', 'redact', b({ op: 'patch-comment-redact', rid, id, revision: rev, comment: note }));
    }
    await step('patch-label-assign', 'remove label', b({ op: 'patch-label', rid, id, remove: ['test'] }));
    await step('patch-label-assign', 'label again', b({ op: 'patch-label', rid, id, add: ['test'] }));
    await step('patch-checkout', 'checkout', () => bridge(APP, { op: 'patch-checkout', rid, id }));
    const br = (await bridge(APP, { op: 'git-branches', dir })).output.split('\n').map((l) => l.split('\x1f')).find((f) => f[0]?.startsWith('patch/'))?.[0];
    await step('patch-checkout', 'checkout made a patch branch', async () => ({ ok: !!br, output: br ?? '' }));
    if (br) {
      await bridge(APP, { op: 'git-switch', dir, name: br });
      await writeFile(join(WORKSPACE, dir, 'feature.txt'), 'feature\nsecond revision\n');
      await bridge(APP, { op: 'git-stage', dir, files: ['feature.txt'] });
      await bridge(APP, { op: 'git-commit', dir, message: 'Second revision' });
      await step('patch-update', 'push a new revision', b({ op: 'git-push-current', dir }));
      await step('patch-update', 'patch has two revisions', () => api(APP, `/repos/${rid}/patches/${id}`), (r) => ((r.body?.revisions?.length ?? 0) >= 2 ? true : `revisions: ${r.body?.revisions?.length}`));
    }
    await step('patch-label-assign', 'assign self', b({ op: 'patch-assign', rid, id, add: [did] }));
    await step('rad-cob', 'cob list (patches)', b({ op: 'cob-list', rid, type: 'xyz.radicle.patch' }), has(/[0-9a-f]{7}/));
    const revs = (await api(APP, `/repos/${rid}/patches/${id}`)).body?.revisions ?? [];
    if (revs.length >= 2) await step('patch-edit-redact', 'redact the newest revision', b({ op: 'patch-redact', rid, revision: revs[revs.length - 1].id }));
  }

  // Merge the patch into main and push; Radicle then marks it merged.
  if (patch) {
    const br = (await bridge(APP, { op: 'git-branches', dir })).output.split('\n').map((l) => l.split('\x1f')).find((f) => f[0]?.startsWith('patch/'))?.[0];
    await bridge(APP, { op: 'git-switch', dir, name: 'main' });
    if (br) await step('patch-merge', 'merge the patch branch', b({ op: 'git-merge', dir, name: br }));
    await step('patch-merge', 'push main', b({ op: 'git-push', dir, remote: 'rad', branch: 'main' }));
    await step('patch-merge', 'patch shows as merged', () => api(APP, `/repos/${rid}/patches/${patch.id}`), (r) => (r.body?.state?.status === 'merged' ? true : `state: ${JSON.stringify(r.body?.state)}`));
  }

  // Repository pages: the guided merge, on a second patch. It refuses a working copy with
  // uncommitted changes, so put away what the earlier steps left behind.
  await bridge(APP, { op: 'git-stash-push', dir, message: 'left over from earlier steps' });
  await bridge(APP, { op: 'git-switch', dir, name: 'main' });
  await bridge(APP, { op: 'git-branch-create', dir, name: 'guided' });
  await writeFile(join(WORKSPACE, dir, 'guided.txt'), 'guided\n');
  await bridge(APP, { op: 'git-stage', dir, files: ['guided.txt'] });
  await bridge(APP, { op: 'git-commit', dir, message: 'Guided merge patch' });
  await bridge(APP, { op: 'git-push-patch', dir });
  await bridge(APP, { op: 'git-switch', dir, name: 'main' });
  const ids = (await bridge(APP, { op: 'cob-list', rid, type: 'xyz.radicle.patch' })).output.match(/\b[0-9a-f]{40}\b/g) ?? [];
  let guided;
  for (const id of ids) { const x = (await api(APP, `/repos/${rid}/patches/${id}`)).body; if (x?.title === 'Guided merge patch') guided = x; }
  if (guided) {
    const r = guided.revisions[guided.revisions.length - 1];
    await step('patch-merge', 'guided merge', b({ op: 'patch-merge', rid, id: guided.id, revision: r.id, oid: r.oid, branch: 'main' }));
    await step('patch-merge', 'guided merge shows as merged', () => api(APP, `/repos/${rid}/patches/${guided.id}`), (x) => (x.body?.state?.status === 'merged' ? true : `state: ${JSON.stringify(x.body?.state)}`));
  } else results.push({ feature: 'patch-merge', label: 'guided merge', ok: false, output: '', error: 'the second patch was not created' });

  // Repository pages: a picture comes back as base64 text, which the image preview relies on.
  await writeFile(join(WORKSPACE, dir, 'dot.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
  await bridge(APP, { op: 'git-stage', dir, files: ['dot.png'] });
  await bridge(APP, { op: 'git-commit', dir, message: 'Add a picture' });
  await bridge(APP, { op: 'git-push', dir, remote: 'rad', branch: 'main' });
  const tip = (await bridge(APP, { op: 'git-log', dir })).output.split('\x1f')[0];
  await step('source-browse', 'GET a picture', () => api(APP, `/repos/${rid}/blob/${tip}/dot.png`), (x) => (x.body?.binary && x.body.content?.startsWith('iVBOR') ? true : `binary: ${x.body?.binary}, content starts: ${String(x.body?.content).slice(0, 20)}`));

  // Peer: seed, fetch, fork and clean the repository.
  if (PEER) {
    await step('rad-seed', 'peer: seed', p({ op: 'seed', rid }));
    await step('rad-sync', 'peer: sync fetch', p({ op: 'sync', rid, mode: 'fetch' }));
    await step('rad-checkout', 'peer: rad checkout', p({ op: 'git-checkout-rid', rid }));
    await step('rad-clone', 'peer: rad clone into the workspace', p({ op: 'clone', rid, name: `${name}-clone`, seeds: [nid] }));
    const head = (await bridge(APP, { op: 'git-log', dir, limit: 1 })).output.split('\x1f')[0];
    const watch = bridge(APP, { op: 'watch', rid, ref: 'refs/heads/main', seconds: 40 });
    await new Promise((r) => setTimeout(r, 3000));
    await writeFile(join(WORKSPACE, dir, 'watched.txt'), 'changed\n');
    await bridge(APP, { op: 'git-stage', dir, files: ['watched.txt'] });
    await bridge(APP, { op: 'git-commit', dir, message: 'Change main for the watch' });
    await bridge(APP, { op: 'git-push', dir, remote: 'rad', branch: 'main' });
    await step('rad-watch', 'watch sees main change', () => watch);
    void head;
    await step('rad-fork', 'peer: fork', p({ op: 'fork', rid }));
    await step('rad-remote', 'add peer as remote', b({ op: 'git-rad-remote-add', dir, nid: peerNid, name: 'peer' }));
    await step('rad-remote', 'remove peer remote', b({ op: 'git-rad-remote-rm', dir, name: 'peer' }));
    await step('rad-inbox', 'peer: inbox', p({ op: 'inbox' }));
  // People pages: a notification that the peer can open and clear. Printed in full.
  await step('rad-inbox', 'open an issue for the peer inbox', b({ op: 'issue-open', rid, title: 'Inbox check', description: 'For the peer inbox.' }));
  await bridge(APP, { op: 'sync', rid, mode: 'announce' });
  await step('rad-inbox', 'peer: fetch the new issue', p({ op: 'sync', rid, mode: 'fetch' }));
  const inbox = await step('rad-inbox', 'peer: inbox after an issue', p({ op: 'inbox' }), (r) => { console.log(r.output); return true; });
  const note = (inbox.output?.match(/^\s*│\s*(?:●\s*)?(\d+)\s/m) ?? [])[1];
  if (note) {
    await step('rad-inbox', 'peer: inbox show', p({ op: 'inbox-show', id: note }), (r) => { console.log(r.output); return true; });
    await step('rad-inbox', 'peer: inbox clear one', p({ op: 'inbox-clear', id: note }));
  }
  await step('rad-inbox', 'peer: inbox clear all', p({ op: 'inbox-clear', all: true }));
    await step('rad-node-routing', 'routing shows the repository', b({ op: 'node-routing' }));
    await step('rad-clean', 'peer: clean', p({ op: 'clean', rid }));
    await step('rad-follow', 'unfollow peer', b({ op: 'unfollow', nid: peerNid }));
    await step('rad-block', 'block peer', b({ op: 'block', target: peerNid }));
  }

  // A private repository, then publish it.
  const priv = `${name}-private`;
  await bridge(APP, { op: 'git-init', name: priv });
  await writeFile(join(WORKSPACE, priv, 'README.md'), '# Private\n');
  await bridge(APP, { op: 'git-stage', dir: priv, files: ['README.md'] });
  await bridge(APP, { op: 'git-commit', dir: priv, message: 'Private start' });
  await step('rad-init', 'rad init (private)', b({ op: 'git-rad-init', dir: priv, name: priv, description: '', private: true }), has(/rad:z/));
  const privRid = (JSON.parse((await bridge(APP, { op: 'git-workspaces' })).output || '[]').find((w) => w.name === priv) ?? {}).rid;
  if (privRid) await step('rad-publish', 'publish', b({ op: 'publish', rid: privRid }));

  await githubSync();
  await finish();
}

// Radicle CI. The second node runs the broker: it reacts only to changes it receives from another
// node, so this host pushes two throwaway repositories with .radicle/native.yaml and the second node
// fetches them. One script passes and one fails; both results must come back from the broker.
async function ciRuns(rid, fits, label, seconds = 420) {
  return step('radicle-ci', label, async () => {
    const until = Date.now() + seconds * 1000;
    let runs = [];
    do {
      const r = await bridge(PEER, { op: 'ci-runs' });
      runs = r.ok ? JSON.parse(r.output || '[]').filter((x) => x.rid === rid) : [];
      const hit = runs.find(fits);
      if (hit) return { ok: true, output: JSON.stringify(hit) };
      await new Promise((r) => setTimeout(r, 4000));
    } while (Date.now() < until);
    const log = await bridge(PEER, { op: 'ci-log', lines: 60 });
    return { ok: false, output: '', error: `runs ${JSON.stringify(runs.map((x) => [x.state, x.result, x.branch, x.commit?.slice(0, 7)]))}; broker log: ${log.output?.slice(-600)}` };
  });
}

async function ciRepo(name, script) {
  await bridge(APP, { op: 'git-init', name });
  await mkdir(join(WORKSPACE, name, '.radicle'), { recursive: true });
  await writeFile(join(WORKSPACE, name, 'README.md'), `# ${name}\n\nThrowaway repository for the Radicle CI live test.\n`);
  await writeFile(join(WORKSPACE, name, '.radicle', 'native.yaml'), `shell: |\n${script.split('\n').map((l) => `  ${l}`).join('\n')}\n`);
  await bridge(APP, { op: 'git-stage', dir: name, files: ['README.md', '.radicle/native.yaml'] });
  await bridge(APP, { op: 'git-commit', dir: name, message: 'Add a CI script' });
  await step('radicle-ci', `${name}: rad init`, b({ op: 'git-rad-init', dir: name, name, description: 'Radicle CI live test', branch: 'main' }), has(/rad:z/));
  const rid = JSON.parse((await bridge(APP, { op: 'git-workspaces' })).output || '[]').find((w) => w.name === name)?.rid;
  if (!rid) return null;
  await step('radicle-ci', `${name}: second node seeds it`, p({ op: 'seed', rid }));
  await step('radicle-ci', `${name}: second node fetches it`, p({ op: 'sync', rid, mode: 'fetch' }));
  // A push after the first fetch, so the broker also sees a branch update from a delegate.
  await writeFile(join(WORKSPACE, name, 'pushed.txt'), `${Date.now()}\n`);
  await bridge(APP, { op: 'git-stage', dir: name, files: ['pushed.txt'] });
  await bridge(APP, { op: 'git-commit', dir: name, message: 'A push for CI' });
  await step('radicle-ci', `${name}: push`, b({ op: 'git-push', dir: name, remote: 'rad', branch: 'main' }));
  await bridge(APP, { op: 'sync', rid, mode: 'announce' });
  await step('radicle-ci', `${name}: second node fetches the push`, p({ op: 'sync', rid, mode: 'fetch' }));
  return rid;
}

async function radicleCi() {
  await signIn(APP);
  await signIn(PEER);
  const status = await step('radicle-ci', 'the broker and the native adapter are installed', p({ op: 'ci-status' }), (r) => { const s = JSON.parse(r.output); return s.installed && s.versions.native ? true : `not installed: ${JSON.stringify(s.versions)}`; });
  console.log(status.output);
  await step('radicle-ci', 'settings are saved and read back by cib', p({ op: 'ci-save', settings: { ...JSON.parse(status.output || '{}').settings, max_run_time: '10min' } }));
  await step('radicle-ci', 'switch the broker on', p({ op: 'ci-on', on: true }));
  await step('radicle-ci', 'the broker is running', p({ op: 'ci-status' }), (r) => (JSON.parse(r.output).running ? true : `not running: ${r.output}`));
  const pass = await ciRepo(`ci-pass-${randomBytes(3).toString('hex')}`, 'echo "ci-live-pass"\ntest -f README.md');
  const fail = await ciRepo(`ci-fail-${randomBytes(3).toString('hex')}`, 'echo "ci-live-fail"\nexit 3');
  if (pass) {
    const ok = await ciRuns(pass, (x) => x.state === 'finished' && x.result === 'success', 'a passing script gives a passed run');
    const run = ok.ok ? JSON.parse(ok.output) : null;
    if (run) {
      await step('radicle-ci', 'the run log has the script output', p({ op: 'ci-run', id: run.id }), (r) => (/ci-live-pass/.test(JSON.parse(r.output).log) ? true : `log: ${JSON.parse(r.output).log?.slice(0, 300)}`));
      await step('radicle-ci', 'job status for the commit', p({ op: 'ci-job', rid: pass, sha: run.commit }), (r) => (JSON.parse(r.output).jobs.some((j) => j.status === 'passed') ? true : r.output));
      await step('radicle-ci', 'job record (xyz.radworks.job) on the second node', () => bridge(PEER, { op: 'cob-list', rid: pass, type: 'xyz.radworks.job' }), (r) => { console.log(r.output); return true; });
      const before = JSON.parse((await bridge(PEER, { op: 'ci-runs' })).output || '[]').filter((x) => x.rid === pass).length;
      await step('radicle-ci', 'run again', p({ op: 'ci-trigger', rid: pass, branch: 'main', commit: run.commit }));
      await step('radicle-ci', 'the new run is listed', async () => {
        const until = Date.now() + 240_000;
        let n = before;
        do { n = JSON.parse((await bridge(PEER, { op: 'ci-runs' })).output || '[]').filter((x) => x.rid === pass).length; if (n > before) return { ok: true, output: `${n} runs` }; await new Promise((r) => setTimeout(r, 4000)); } while (Date.now() < until);
        return { ok: false, output: '', error: `still ${n} runs` };
      });
    }
  }
  if (fail) await ciRuns(fail, (x) => x.state === 'finished' && x.result === 'failure', 'a failing script gives a failed run');
  await step('radicle-ci', 'switch the broker off', p({ op: 'ci-on', on: false }));
  await finish();
}

// Encrypted storage and big files, between two real nodes. Throwaway random data only. The part
// size is lowered to 200 KiB (the nodes keep Radicle's real 500 MiB fetch limit), so about 1 MiB
// of data spans several part repositories. The second node fetches the master and every part,
// checks them and joins them; a wrong password is refused there.
async function storageLive() {
  await signIn(APP);
  await signIn(PEER);
  const nidOf = async (base) => ((await bridge(base, { op: 'self' })).output.match(/z6Mk\w+/) ?? [''])[0];
  const appNid = await nidOf(APP);
  const peerNid = await nidOf(PEER);
  await step('storage', 'connect to the second node', b({ op: 'node-connect', address: `${peerNid}@${PEER_HOST}:8776` }));
  const json = (r) => { try { return JSON.parse(r.output); } catch { return null; } };
  const sha = (buf) => createHash('sha256').update(buf).digest('hex');
  const put = async (base, id, offset, body) => fetch(`${base}/bridge/upload/${id}?offset=${offset}`, { method: 'PUT', headers: { ...sessions.get(base), 'content-type': 'application/octet-stream' }, body });
  const PART = 200 * 1024;
  const password = `${randomBytes(15).toString('base64url')} Live-7!`;
  const disk = `live-disk-${randomBytes(3).toString('hex')}`;
  await step('storage', 'a weak password is refused', async () => { const r = await bridge(APP, { op: 'storage-create', name: `${disk}-weak`, password: 'short' }); return { ok: !r.ok && !`${r.error}`.includes('short'), output: r.error }; });
  await step('storage', 'create a private disk that allows the second node', b({ op: 'storage-create', name: disk, password, visibility: 'private', allow: [`did:key:${peerNid}`], partSize: PART, auto: false }), (r) => (json(r)?.locked === false ? true : r.output));
  const files = [['photos/one.bin', randomBytes(600 * 1024)], ['two.bin', randomBytes(350 * 1024)]];
  for (const [path, data] of files) {
    await step('storage', `upload ${path} into the disk in pieces`, async () => {
      const u = json(await bridge(APP, { op: 'upload-start', name: path.split('/').pop(), size: data.length, target: { kind: 'disk', disk, path } }));
      if (!u) return { ok: false, error: 'not started' };
      let at = 0;
      while (at < data.length) {
        const r = await put(APP, u.id, at, data.subarray(at, at + 256 * 1024));
        const v = await r.json();
        if (typeof v.received !== 'number') return { ok: false, error: JSON.stringify(v) };
        at = v.received;
      }
      return { ok: true, output: `${at} bytes` };
    });
  }
  // A finished upload is added to the disk in the background, so the list can lag for a moment.
  await step('storage', 'the disk lists its files', async () => {
    const until = Date.now() + 60_000;
    let r;
    do { r = await bridge(APP, { op: 'storage-files', name: disk }); if (json(r)?.length === 2) return r; await new Promise((w) => setTimeout(w, 1000)); } while (Date.now() < until);
    return { ok: false, output: r.output, error: 'still not both files' };
  });
  await step('storage', 'sync the disk to Radicle', b({ op: 'storage-sync', name: disk }));
  const synced = await step('storage', 'the sync finishes with several parts', async () => {
    const until = Date.now() + 300_000;
    let s;
    do { s = json(await bridge(APP, { op: 'storage-sync-status', name: disk })); if (s?.state === 'done' && s.master) return { ok: true, output: JSON.stringify(s) }; if (s?.error && !s.running) break; await new Promise((r) => setTimeout(r, 2000)); } while (Date.now() < until);
    return { ok: false, error: JSON.stringify(s) };
  }, (r) => (JSON.parse(r.output).parts.length >= 4 ? true : `only ${JSON.parse(r.output).parts.length} parts`));
  const master = json(synced)?.master;
  if (master) {
    await step('storage', 'second node: a wrong password is refused', async () => { const r = await bridge(PEER, { op: 'storage-import', name: `${disk}-wrong`, master, password: `${password}x`, seeds: [appNid] }); return { ok: !r.ok, output: r.error }; });
    await step('storage', 'second node: fetch the master and every part, check and open', p({ op: 'storage-import', name: disk, master, password, seeds: [appNid] }), (r) => (json(r)?.readOnly ? true : r.output));
    for (const [path, data] of files) {
      await step('storage', `second node: ${path} comes back the same`, async () => {
        const t = json(await bridge(PEER, { op: 'storage-download', name: disk, path }));
        if (!t) return { ok: false, error: 'no download' };
        const got = Buffer.from(await (await fetch(`${PEER}${t.url}`)).arrayBuffer());
        return { ok: sha(got) === sha(data), output: `${got.length} bytes`, error: 'different bytes' };
      });
    }
    await step('storage', 'lock the disk', b({ op: 'storage-lock', name: disk }));
    await step('storage', 'a locked disk lists nothing', async () => { const r = await bridge(APP, { op: 'storage-files', name: disk }); return { ok: !r.ok && /locked/i.test(r.error), output: r.error }; });
  }

  // A big file through the host: uploaded in pieces with a break in the middle, split in the background.
  const big = randomBytes(1100 * 1024);
  const repo = `live-big-${randomBytes(3).toString('hex')}`;
  const started = await step('host-upload-split', 'announce a big upload', b({ op: 'upload-start', name: 'live-video.bin', size: big.length, lastModified: 1, partSize: 256 * 1024, target: { kind: 'split', name: repo, visibility: 'public' } }));
  const id = json(started)?.id;
  if (id) {
    await step('host-upload-split', 'first piece', async () => { const r = await put(APP, id, 0, big.subarray(0, 300 * 1024)); return { ok: r.ok, output: JSON.stringify(await r.json()) }; });
    await step('host-upload-split', 'the same file again continues the same upload', b({ op: 'upload-start', name: 'live-video.bin', size: big.length, lastModified: 1, target: { kind: 'split', name: repo, visibility: 'public' } }), (r) => (json(r)?.id === id && json(r)?.received === 300 * 1024 ? true : r.output));
    await step('host-upload-split', 'a piece at the wrong place is refused with where to go on', async () => { const r = await put(APP, id, 0, big.subarray(0, 10)); const v = await r.json(); return { ok: r.status === 409 && v.received === 300 * 1024, output: JSON.stringify(v) }; });
    await step('host-upload-split', 'the rest', async () => { const r = await put(APP, id, 300 * 1024, big.subarray(300 * 1024)); return { ok: r.ok, output: JSON.stringify(await r.json()) }; });
    const done = await step('host-upload-split', 'split, published and told to the network in the background', async () => {
      const until = Date.now() + 300_000;
      let s;
      do { s = json(await bridge(APP, { op: 'upload-status', id })); if (s?.state === 'done') return { ok: true, output: JSON.stringify(s) }; await new Promise((r) => setTimeout(r, 2000)); } while (Date.now() < until);
      return { ok: false, error: JSON.stringify(s) };
    }, (r) => (JSON.parse(r.output).parts.length === 5 ? true : `parts: ${JSON.parse(r.output).parts.length}`));
    const bigMaster = json(done)?.master;
    if (bigMaster) await step('host-upload-split', 'second node: fetch and join, same SHA-256', p({ op: 'upload-join', master: bigMaster, seeds: [appNid] }), (r) => (json(r)?.sha256 === sha(big) ? true : r.output));
  }
  if (process.env.FULL_SIZE === '1') { await fullSize(b, p, put, appNid, json); await fullHistory(b, p, appNid, json); }
  await finish();
}

/**
 * Over the real limit: 1100 MiB of throwaway data, made piece by piece so it never sits in memory,
 * uploaded with the default part size, split into part repositories over Radicle's 500 MiB fetch
 * limit, and joined on the second node with the same SHA-256.
 */
async function fullSize(b, p, put, appNid, json) {
  const { createHash } = await import('node:crypto');
  const SIZE = 1100 * 1024 * 1024;
  const PIECE = 8 * 1024 * 1024; // the host takes pieces of at most 16 MiB
  const piece = (i) => { const out = Buffer.alloc(Math.min(PIECE, SIZE - i * PIECE)); let h = createHash('sha256').update(`piece ${i}`).digest(); for (let o = 0; o < out.length; o += 32) { h.copy(out, o); h = createHash('sha256').update(h).digest(); } return out; };
  const whole = createHash('sha256');
  const repo = `live-full-${randomBytes(3).toString('hex')}`;
  const started = await step('split-master', 'announce a 1100 MiB upload with the default part size', b({ op: 'upload-start', name: 'live-full.bin', size: SIZE, lastModified: 2, target: { kind: 'split', name: repo, visibility: 'public' } }));
  const id = json(started)?.id;
  if (!id) return;
  await step('split-master', 'send every piece', async () => {
    for (let i = 0; i * PIECE < SIZE; i++) { const data = piece(i); whole.update(data); const r = await put(APP, id, i * PIECE, data); if (!r.ok) return { ok: false, error: `piece ${i}: ${r.status} ${await r.text()}` }; }
    return { ok: true, output: '' };
  });
  const sum = whole.digest('hex');
  const done = await step('split-master', 'split over the fetch limit and published', async () => {
    const until = Date.now() + 40 * 60_000;
    let s;
    do { s = json(await bridge(APP, { op: 'upload-status', id })); if (s?.state === 'done') return { ok: true, output: JSON.stringify(s) }; if (s?.state === 'failed') break; await new Promise((r) => setTimeout(r, 5000)); } while (Date.now() < until);
    return { ok: false, error: JSON.stringify(s) };
  }, (r) => (JSON.parse(r.output).parts.length >= 3 ? true : `parts: ${JSON.parse(r.output).parts.length}`));
  const master = json(done)?.master;
  if (master) await step('split-master', 'second node: fetch every part over the limit, join, same SHA-256', p({ op: 'upload-join', master, seeds: [appNid] }), (r) => (json(r)?.sha256 === sum ? true : r.output));
}

/**
 * Git history over the real limit: a throwaway working copy with three commits of 230 MiB of data
 * that does not compress, split into history bundles, published as part repositories and a master,
 * and joined on the second node into a working copy with the same newest commit.
 */
async function fullHistory(b, p, appNid, json) {
  const { createHash } = await import('node:crypto');
  const { open } = await import('node:fs/promises');
  const { execFileSync } = await import('node:child_process');
  const dir = `live-history-${randomBytes(3).toString('hex')}`;
  await step('split-git-history', 'a new working copy', b({ op: 'git-init', name: dir }));
  await step('split-git-history', 'three commits of 230 MiB each', async () => {
    for (let c = 1; c <= 3; c++) {
      const f = await open(join(WORKSPACE, dir, `data-${c}.bin`), 'w');
      let h = createHash('sha256').update(`history ${dir} ${c}`).digest();
      const chunk = Buffer.alloc(8 * 1024 * 1024);
      for (let n = 0; n < 230 / 8; n++) { for (let o = 0; o < chunk.length; o += 32) { h.copy(chunk, o); h = createHash('sha256').update(h).digest(); } await f.write(chunk); }
      await f.close();
      const st = await bridge(APP, { op: 'git-stage', dir, files: [`data-${c}.bin`] });
      if (!st.ok) return st;
      const cm = await bridge(APP, { op: 'git-commit', dir, message: `Data ${c}` });
      if (!cm.ok) return cm;
    }
    return { ok: true, output: '' };
  });
  const head = execFileSync('git', ['-c', 'safe.directory=*', '-C', join(WORKSPACE, dir), 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const done = await step('split-git-history', 'split the history over the fetch limit and publish it', b({ op: 'split-git-publish', dir }), (r) => (json(r)?.split && json(r).parts.length >= 2 ? true : r.output));
  const master = json(done)?.master;
  if (master) await step('split-git-history', 'second node: fetch every part, join, same newest commit', p({ op: 'upload-join', master, seeds: [appNid] }), (r) => (json(r)?.head === head ? true : r.output));
}

async function finish() {
  const byFeature = {};
  for (const r of results) (byFeature[r.feature] ??= []).push(r);
  const summary = Object.entries(byFeature).map(([feature, rs]) => ({ feature, ok: rs.every((r) => r.ok), steps: rs.length }));
  await writeFile(OUT, JSON.stringify({ results, summary }, null, 2));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} steps passed; ${summary.filter((s) => s.ok).length}/${summary.length} features fully passed.`);
  process.exitCode = failed ? 1 : 0;
}

main().catch(async (e) => { console.error(e); await finish(); process.exitCode = 1; });
