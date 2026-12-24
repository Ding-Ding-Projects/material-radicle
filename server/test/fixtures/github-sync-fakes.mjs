// Fakes for the GitHub sync tests: a GitHub REST API and a world of git and rad that lives in one
// JSON file, so a second process sees what the first one did. Nothing real is touched.
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';

export const TOKEN = 'ghp_faketokenfaketokenfaketoken0123';
export const API = 'http://127.0.0.1:9';
export const WEB = 'http://127.0.0.1:9';
const NID = 'z6MknSLrJoTcukLrE435hVNQT4JUhbvWLX4kUzqkEStBU8Vi';
const oid = (n) => n.toString(16).padStart(40, '0');

/** Repositories as the GitHub API lists them. */
export function githubRepos(count = 3) {
  return Array.from({ length: count }, (_, i) => ({
    id: 100 + i, name: `repo-${i}`, full_name: `demo-org/repo-${i}`, owner: { login: 'demo-org', type: 'Organization' },
    description: `Test repository ${i}`, language: 'Go', size: 10, stargazers_count: i, private: i === 2, visibility: i === 2 ? 'private' : 'public',
    fork: false, archived: false, is_template: false, topics: ['demo'], pushed_at: '2026-12-01T00:00:00Z', default_branch: 'main',
    clone_url: `${WEB}/demo-org/repo-${i}.git`, html_url: `${WEB}/demo-org/repo-${i}`,
  }));
}

/** A GitHub API that pages its repository list two at a time and checks the token. */
export function fakeGithub(repos, calls = []) {
  return async (url, init = {}) => {
    calls.push({ url: String(url), auth: init.headers?.authorization });
    if (init.headers?.authorization !== `Bearer ${TOKEN}`) return new Response('{}', { status: 401 });
    const u = new URL(url);
    if (u.pathname === '/user') return Response.json({ login: 'demo-user', name: 'Demo' });
    if (u.pathname === '/user/repos') {
      const page = Number(u.searchParams.get('page') ?? 1);
      const slice = repos.slice((page - 1) * 2, page * 2);
      const more = page * 2 < repos.length;
      const next = new URL(u); next.searchParams.set('page', String(page + 1));
      return Response.json(slice, { headers: more ? { link: `<${next}>; rel="next", <${u}>; rel="first"` } : {} });
    }
    return new Response('{}', { status: 404 });
  };
}

export function newWorld(file, repos) {
  const github = {};
  for (const r of repos) github[r.clone_url] = { 'refs/heads/main': oid(r.id), 'refs/tags/v1': oid(r.id + 1000) };
  writeFileSync(file, JSON.stringify({ github, local: {}, rad: {}, counts: { fetch: 0, init: 0, push: 0, announce: 0, allow: 0 }, slowPush: 0, slowAt: 0, headers: [], argv: [] }));
}
// Windows refuses a rename or a read for a moment while the other process has the file open.
function retrying(work) {
  for (let i = 0; ; i++) {
    try { return work(); }
    catch (e) {
      if (i >= 100 || !['EPERM', 'EACCES', 'EBUSY', 'ENOENT'].includes(e.code)) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
}
export const readWorld = (file) => retrying(() => JSON.parse(readFileSync(file, 'utf8')));
function writeWorld(file, w) { const temp = `${file}.${process.pid}.new`; writeFileSync(temp, JSON.stringify(w)); retrying(() => renameSync(temp, file)); }

/** exec(cmd, args, { cwd, config }) for git and rad, acting on the world file. */
export function fakeExec(file) {
  let n = 0;
  return async (cmd, args, { cwd, config = [] } = {}) => {
    const w = readWorld(file);
    const ok = (output = '') => { writeWorld(file, w); return { ok: true, output }; };
    const no = (error) => { writeWorld(file, w); return { ok: false, output: '', error }; };
    w.argv.push([cmd, ...args].join(' '));
    const here = w.local[cwd];
    const line = (refs) => Object.entries(refs).map(([r, o]) => `${o}\t${r}`).join('\n');
    if (cmd === 'rad' && args[0] === '--version') return ok('rad 1.0.0');
    if (cmd === 'rad' && args[0] === 'path') return ok('/fake-rad-home\n');
    if (cmd === 'rad' && args[0] === 'self') return ok(`${NID}\n`);
    if (cmd === 'git' && args[0] === '--git-dir') {
      const rid = `rad:${args[1].split(/[\\/]/).pop()}`;
      return w.rad[rid] ? ok(Object.entries(w.rad[rid].refs).map(([r, o]) => `${o} refs/namespaces/${NID}/${r}`).join('\n')) : no('no such repository');
    }
    if (cmd === 'git' && args[0] === 'init') { const wd = args[args.length - 1]; mkdirSync(join(wd, '.git'), { recursive: true }); w.local[wd] = { refs: {}, rid: '' }; return ok(); }
    if (!here) return no(`not a repository: ${cwd}`);
    if (cmd === 'git' && args[0] === 'fetch') {
      const url = args.find((a) => /^https?:/.test(a));
      w.headers.push(...config.map(([k, v]) => `${k}=${v}`));
      if (!w.github[url]) return no('not found');
      here.refs = { ...w.github[url] };
      w.counts.fetch++;
      return ok();
    }
    if (cmd === 'git' && args[0] === 'rev-parse') return here.refs[args[args.length - 1]] ? ok(here.refs[args[args.length - 1]]) : no('missing');
    if (cmd === 'git' && args[0] === 'reset') return ok();
    if (cmd === 'git' && args[0] === 'count-objects') return ok('count: 0\nsize: 0\nin-pack: 3\nsize-pack: 12\n');
    if (cmd === 'rad' && args[0] === 'inspect') return here.rid ? ok(`${here.rid}\n`) : no('not a Radicle repository');
    if (cmd === 'rad' && args[0] === 'init') {
      here.rid = `rad:z${'4'.repeat(20)}${String(++n).padStart(3, '1')}${Object.keys(w.rad).length + 1}`.replace(/0/g, 'a');
      w.rad[here.rid] = { refs: {}, private: args.includes('--private'), announced: false, allow: [] };
      w.counts.init++;
      return ok(`Repository ${here.rid} created.`);
    }
    if (cmd === 'git' && args[0] === 'for-each-ref') return ok(Object.entries(here.refs).map(([r, o]) => `${o} ${r}`).join('\n'));
    if (cmd === 'git' && args[0] === 'ls-remote') return here.rid ? ok(line(w.rad[here.rid].refs)) : no('no rad remote');
    if (cmd === 'git' && args[0] === 'push') {
      const specs = args.slice(2).filter((a) => a.includes(':'));
      const refs = Object.keys(here.refs).filter((r) => (specs.length ? specs.includes(`${r}:${r}`) : r.startsWith(args.includes('--tags') ? 'refs/tags/' : 'refs/heads/')));
      // A slow network: one ref has arrived, the rest have not, when the process is killed.
      const slow = w.slowPush && w.counts.push + 1 === w.slowAt;
      w.counts.push++;
      for (const r of slow ? refs.slice(0, 1) : refs) w.rad[here.rid].refs[r] = here.refs[r];
      w.pushed = [...(w.pushed ?? []), ...(slow ? refs.slice(0, 1) : refs)];
      writeWorld(file, w);
      if (slow) await new Promise((r) => setTimeout(r, w.slowPush));
      return { ok: true, output: '' };
    }
    if (cmd === 'rad' && args[0] === 'sync') { w.rad[args[1]].announced = true; w.counts.announce++; return ok('Synced with 1 node'); }
    if (cmd === 'rad' && args[0] === 'id') { const rid = args[args.indexOf('--repo') + 1]; w.rad[rid].allow.push(...args.filter((a, i) => args[i - 1] === '--allow')); w.counts.allow++; return ok(); }
    return no(`fake does not know: ${cmd} ${args.join(' ')}`);
  };
}
