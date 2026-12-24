// Extensions: programs in a folder that are handed a little JSON and answer with JSON. They run
// apart from the app, only after the owner has allowed exactly what they are now, with only what
// their permissions cover, for a limited time and with a limited answer.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { BUILTINS } from './extension-builtins.mjs';
import { safePath, WORKSPACE } from './git-safe.mjs';

export const API = 1;
export const TIME_LIMIT = 10_000;
export const ANSWER_LIMIT = 256 * 1024;
const dir = () => resolve(process.env.EXTENSIONS_DIR ?? join(process.env.RAD_HOME ?? homedir(), 'material-radicle-extensions'));
const ID = /^[a-z0-9][a-z0-9-]{0,49}$/;

/** What each hook may be told and may answer, and the permission each part needs. */
export const HOOKS = {
  'issue.new': { read: { title: 'issue.read', description: 'issue.read' }, write: { title: 'issue.write', description: 'issue.write', notes: 'issue.read' } },
  'commit.message': { read: { message: 'commit.read' }, write: { message: 'commit.write', notes: 'commit.read' } },
  'repo.commits': { read: { commits: 'history.read' }, write: { text: 'history.read' } },
};
export const PERMISSIONS = ['issue.read', 'issue.write', 'commit.read', 'commit.write', 'history.read'];

const fail = (error) => ({ ok: false, output: '', error });
const done = (value) => ({ ok: true, output: JSON.stringify(value) });

export function checkManifest(raw) {
  const text = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;
  if (!raw || typeof raw !== 'object') return 'extension.json must hold an object.';
  if (!ID.test(raw.id ?? '')) return 'The id must be lower-case letters, digits and dashes.';
  if (!text(raw.name, 60)) return 'A name of up to 60 characters is needed.';
  if (!/^\d+\.\d+\.\d+$/.test(raw.version ?? '')) return 'The version must look like 1.0.0.';
  if (raw.api !== API) return `This app speaks extension API ${API}.`;
  if (!text(raw.description, 300)) return 'A description of up to 300 characters is needed.';
  if (!Array.isArray(raw.hooks) || !raw.hooks.length || !raw.hooks.every((h) => Object.hasOwn(HOOKS, h))) return `Hooks must be chosen from ${Object.keys(HOOKS).join(', ')}.`;
  if (!Array.isArray(raw.permissions) || !raw.permissions.every((p) => PERMISSIONS.includes(p))) return `Permissions must be chosen from ${PERMISSIONS.join(', ')}.`;
  if (!Array.isArray(raw.run) || !raw.run.length || raw.run.length > 10 || !raw.run.every((a) => text(a, 200) && !a.includes('\0'))) return 'run must be a list: the program, then its arguments.';
  return '';
}

async function files(folder, skipGit, prefix = '', out = []) {
  for (const entry of await readdir(join(folder, prefix), { withFileTypes: true })) {
    if (skipGit && entry.name === '.git') continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    // A link could lead to a file that changes later without changing the fingerprint.
    if (!entry.isDirectory() && !entry.isFile()) throw new Error('An extension may not hold links.');
    if (entry.isDirectory()) await files(folder, skipGit, rel, out);
    else out.push(rel);
    if (out.length > 200) throw new Error('An extension may hold at most 200 files.');
  }
  return out;
}

/** Changes whenever any file of the extension changes, so a changed one has to be allowed again. */
async function fingerprint(folder, skipGit) {
  const hash = createHash('sha256');
  let total = 0;
  for (const rel of (await files(folder, skipGit)).sort()) {
    const data = await readFile(join(folder, rel));
    total += data.length;
    if (total > 5_000_000) throw new Error('An extension may be at most 5 MB.');
    hash.update(`${rel}\0${data.length}\0`).update(data);
  }
  return hash.digest('hex');
}

/** `skipGit` is for a folder about to be added: its Git history is not copied. */
async function load(folder, skipGit = false) {
  try {
    const manifest = JSON.parse(await readFile(join(folder, 'extension.json'), 'utf8'));
    const error = checkManifest(manifest);
    return error ? { error } : { manifest, key: await fingerprint(folder, skipGit) };
  } catch (e) {
    return { error: e.code === 'ENOENT' ? 'There is no extension.json.' : e instanceof SyntaxError ? 'extension.json is not valid JSON.' : e.message };
  }
}

const statePath = () => join(dir(), 'state.json');
async function readState() {
  let s = {};
  try { s = JSON.parse(await readFile(statePath(), 'utf8')); } catch { /* first run */ }
  return { master: s.master !== false, allowed: s.allowed ?? {}, seeded: s.seeded ?? {}, runs: Array.isArray(s.runs) ? s.runs : [] };
}
/** Replaces the file in one step, so a reader never sees half of it and forgets what was allowed. */
async function writeState(s) {
  await writeFile(`${statePath()}.new`, JSON.stringify(s, null, 2));
  await rename(`${statePath()}.new`, statePath());
}

let queue = Promise.resolve();
/** One change to the state at a time, or a listing could undo a switch-off made beside it. */
function locked(work) {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}

/** Writes the built-in extensions once, and updates one only while its files are as it was written. */
async function seed(state) {
  for (const b of BUILTINS) {
    const folder = join(dir(), b.manifest.id);
    const wrote = state.seeded[b.manifest.id];
    if (wrote === 'removed') continue;
    if (existsSync(folder) && (!wrote || (await load(folder)).key !== wrote)) continue;
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, 'extension.json'), JSON.stringify(b.manifest, null, 2));
    await writeFile(join(folder, 'main.mjs'), b.main);
    state.seeded[b.manifest.id] = (await load(folder)).key;
  }
}

const list = () => locked(listNow);

async function listNow() {
  await mkdir(dir(), { recursive: true });
  const state = await readState();
  await seed(state);
  await writeState(state);
  const extensions = [];
  for (const entry of await readdir(dir(), { withFileTypes: true })) {
    if (!entry.isDirectory() || !ID.test(entry.name)) continue;
    const r = await load(join(dir(), entry.name));
    if (r.error || r.manifest.id !== entry.name) { extensions.push({ id: entry.name, error: r.error ?? 'The id and the folder name differ.' }); continue; }
    const before = state.allowed[entry.name];
    extensions.push({
      ...r.manifest, key: r.key,
      state: before?.key === r.key ? 'on' : before ? 'changed' : 'off',
      added: before ? r.manifest.permissions.filter((p) => !before.permissions.includes(p)) : [],
      builtin: BUILTINS.some((b) => b.manifest.id === entry.name),
    });
  }
  return { folder: dir(), master: state.master, extensions, runs: state.runs };
}

function spawnOnce(folder, manifest, request, timeLimit) {
  return new Promise((done_) => {
    const [program, ...args] = manifest.run;
    const node = program === 'node';
    // A clean environment: no tokens, keys or settings of the host are handed over.
    const env = Object.fromEntries(['PATH', 'Path', 'SystemRoot', 'TEMP', 'TMP', 'LANG'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
    if (node) env.ELECTRON_RUN_AS_NODE = '1';
    let out = '';
    let why = '';
    let child;
    try { child = spawn(node ? process.execPath : program, args, { cwd: folder, env, shell: false, windowsHide: true }); }
    catch (e) { done_({ error: `It did not start: ${e.message}` }); return; }
    // A program it started may still hold the pipes open, so close them too or 'close' never comes.
    const stop = (reason) => { why = reason; child.kill('SIGKILL'); child.stdout.destroy(); child.stderr.destroy(); };
    const timer = setTimeout(() => stop(`It ran longer than ${Math.round(timeLimit / 1000)} seconds and was stopped.`), timeLimit);
    // Decoded as a stream, so a character split between two pieces stays whole.
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => { out += d; if (out.length > ANSWER_LIMIT) stop('Its answer was larger than 256 KB and it was stopped.'); });
    child.stderr.resume();
    child.on('error', (e) => { clearTimeout(timer); done_({ error: `It did not start: ${e.message}` }); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (why) return done_({ error: why });
      if (code !== 0) return done_({ error: `It stopped with code ${code}.` });
      try { done_({ answer: JSON.parse(out) }); } catch { done_({ error: 'Its answer was not JSON.' }); }
    });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(request));
  });
}

/** Keeps only the parts of the input or answer that the permissions cover, as plain text. */
export function filter(value, rules, permissions) {
  const out = {};
  for (const [key, needs] of Object.entries(rules)) {
    if (!permissions.includes(needs) || value?.[key] === undefined) continue;
    const v = value[key];
    if (key === 'commits') out[key] = Array.isArray(v) ? v.slice(0, 500).map((c) => ({ subject: String(c?.subject ?? '').slice(0, 500) })) : [];
    else if (key === 'notes') out[key] = Array.isArray(v) ? v.slice(0, 20).map((x) => String(x).slice(0, 500)) : [];
    else out[key] = String(v).slice(0, 100_000);
  }
  return out;
}

export async function runHook(hook, input, { timeLimit = TIME_LIMIT } = {}) {
  if (!Object.hasOwn(HOOKS, hook)) return fail('That is not a hook.');
  const { master, extensions } = await list();
  const results = [];
  let current = { ...(input ?? {}) };
  for (const x of master ? extensions.filter((e) => e.state === 'on' && e.hooks.includes(hook)) : []) {
    const request = { api: API, hook, input: filter(current, HOOKS[hook].read, x.permissions) };
    const r = await spawnOnce(join(dir(), x.id), x, request, timeLimit);
    const answer = r.error ? undefined : filter(r.answer, HOOKS[hook].write, x.permissions);
    results.push({ id: x.id, name: x.name, error: r.error, answer });
    if (answer) current = { ...current, ...answer };
  }
  if (results.length) {
    await locked(async () => {
      const state = await readState();
      state.runs = [...results.map((r) => ({ at: Date.now(), id: r.id, hook, ok: !r.error, error: r.error })), ...state.runs].slice(0, 20);
      await writeState(state);
    });
  }
  return done({ results });
}

async function add(folder, replace) {
  const source = safePath(folder);
  if (!source || source === WORKSPACE || !(await stat(source).then((s) => s.isDirectory(), () => false))) return fail('Give a folder inside the workspace.');
  const r = await load(source, true);
  if (r.error) return fail(r.error);
  const target = join(dir(), r.manifest.id);
  if (source === target || source.startsWith(target + sep)) return fail('That folder is already installed.');
  if (existsSync(target) && !replace) return fail(`An extension with the id ${r.manifest.id} is already there.`);
  // Copied beside it first (a name with a dot is never listed), so a failed copy loses nothing.
  const next = `${target}.new`;
  await rm(next, { recursive: true, force: true });
  await cp(source, next, { recursive: true, filter: (from) => !from.endsWith(`${sep}.git`) });
  await rm(target, { recursive: true, force: true });
  await rename(next, target);
  return done({ added: r.manifest.id });
}

export async function runExtensions(op) {
  try {
    await mkdir(dir(), { recursive: true });
    if (op.op === 'ext-list') return done(await list());
    if (op.op === 'ext-run') return await runHook(op.hook, op.input);
    if (op.op === 'ext-add') return await add(op.folder, op.replace === true);
    return await locked(() => switchExtension(op));
  } catch (e) {
    return fail(e.message);
  }
}

async function switchExtension(op) {
  const state = await readState();
  if (op.op === 'ext-master') state.master = op.on === true;
  else {
    if (!ID.test(op.id ?? '')) return fail('That action is not allowed.');
    if (op.op === 'ext-off') delete state.allowed[op.id];
    else if (op.op === 'ext-allow') {
      const r = await load(join(dir(), op.id));
      if (r.error) return fail(r.error);
      // The key the person was shown must still be what is on disk.
      if (r.key !== op.key) return fail('The extension changed while you were reading. Look again.');
      state.allowed[op.id] = { key: r.key, permissions: r.manifest.permissions };
    } else if (op.op === 'ext-remove') {
      await rm(join(dir(), op.id), { recursive: true, force: true });
      delete state.allowed[op.id];
      if (BUILTINS.some((b) => b.manifest.id === op.id)) state.seeded[op.id] = 'removed';
    } else return fail('That action is not allowed.');
  }
  await writeState(state);
  return done({});
}
