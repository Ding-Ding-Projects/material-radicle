// The private problem log. Off until the person signs in, chooses a private repository and turns it
// on. Only grouped counts are sent, at most once an hour, and the repository is checked every time.
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const HOUR = 3_600_000;
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const WORD = /^[a-z][a-z-]{1,40}$/;

/** Rebuilds each record from allowed fields, so nothing else can ride along. */
export function cleanDiagnostics(items) {
  return (Array.isArray(items) ? items : []).slice(0, 100).flatMap((i) => {
    const time = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);
    const first = time(i?.first), last = time(i?.last);
    if (!WORD.test(i?.category ?? '') || !WORD.test(i?.code ?? '') || !first || !last) return [];
    return [{ category: i.category, code: i.code, count: Math.min(1_000_000, Math.max(1, Math.trunc(i.count) || 1)), first, last, version: /^\d+\.\d+\.\d+$/.test(i.version) ? i.version : 'unknown' }];
  });
}

export function createProblemLog({ file, gh, spawnGh, now = () => Date.now() }) {
  let state = null;
  let signingIn = null;

  async function load() {
    if (!state) {
      try { state = JSON.parse(await readFile(file, 'utf8')); } catch { state = {}; }
      state.queue ??= [];
    }
    return state;
  }
  async function save() {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(state, null, 2));
  }
  const login = async () => { const r = await gh(['api', 'user', '--jq', '.login']); return r.ok ? r.output.trim() : ''; };
  async function repoIsPrivateAndWritable(repo) {
    const r = await gh(['repo', 'view', repo, '--json', 'visibility,viewerPermission']);
    if (!r.ok) return 'The repository cannot be reached.';
    let v;
    try { v = JSON.parse(r.output); } catch { return 'The answer could not be read.'; }
    if (v.visibility !== 'PRIVATE') return 'The repository is not private.';
    if (!['ADMIN', 'MAINTAIN', 'WRITE'].includes(v.viewerPermission)) return 'This account cannot write to the repository.';
    return '';
  }
  async function pause(why) { state.paused = why; await save(); return { ok: false, error: why }; }

  return {
    async status() {
      const s = await load();
      const who = await login();
      if (who) signingIn = null;
      return { signedIn: !!who, login: who || undefined, repo: s.repo, private: !!s.repo, enabled: !!s.enabled, paused: s.paused, queued: s.queue.length, lastSent: s.lastSent ? new Date(s.lastSent).toISOString() : undefined, signingIn: signingIn && { code: signingIn.code, url: signingIn.url } };
    },
    /** Starts the GitHub CLI's device sign-in and hands back the one-time code it prints. */
    signIn() {
      if (signingIn) return Promise.resolve({ ok: true });
      return new Promise((resolve) => {
        const child = spawnGh(['auth', 'login', '--web', '--hostname', 'github.com', '--git-protocol', 'https']);
        let text = '';
        const read = (d) => {
          text += d;
          const code = /code:\s*([A-Z0-9]{4}-[A-Z0-9]{4})/i.exec(text)?.[1];
          if (code && !signingIn) { signingIn = { code, url: 'https://github.com/login/device', child }; resolve({ ok: true }); }
        };
        child.stdout?.on('data', read);
        child.stderr?.on('data', read);
        child.stdin?.write('\n');
        child.on('error', (e) => resolve({ ok: false, error: e.code === 'ENOENT' ? 'The GitHub command line tool (gh) is not installed. Install it from cli.github.com, then try again.' : e.message }));
        child.on('close', (code) => { if (signingIn?.child === child) signingIn = null; resolve(code === 0 ? { ok: true } : { ok: false, error: 'Sign-in did not finish.' }); });
      });
    },
    cancelSignIn() { signingIn?.child.kill(); signingIn = null; },
    async setRepo(name, create) {
      await load();
      if (!NAME.test(name)) return { ok: false, error: 'Use letters, digits, dots, dashes or underscores.' };
      const who = await login();
      if (!who) return { ok: false, error: 'Sign in first.' };
      const repo = `${who}/${name}`;
      if (create) {
        const made = await gh(['repo', 'create', repo, '--private']);
        if (!made.ok) return { ok: false, error: made.error };
      }
      const why = await repoIsPrivateAndWritable(repo);
      if (why) return { ok: false, error: why };
      Object.assign(state, { repo, owner: who, enabled: false, paused: undefined });
      await save();
      return { ok: true };
    },
    async setEnabled(on) {
      await load();
      if (on) {
        if (!state.repo) return { ok: false, error: 'Choose a repository first.' };
        const why = await repoIsPrivateAndWritable(state.repo);
        if (why) return { ok: false, error: why };
      }
      Object.assign(state, { enabled: !!on, paused: undefined });
      await save();
      return { ok: true };
    },
    async add(items) {
      await load();
      const clean = cleanDiagnostics(items);
      if (!state.enabled || !clean.length) return;
      // A batch that has not been tried yet takes the new counts; a tried one never changes.
      const open = state.queue.at(-1);
      if (open && !open.tried) {
        for (const c of clean) {
          const same = open.items.find((i) => i.category === c.category && i.code === c.code && i.version === c.version);
          if (same) { same.count += c.count; same.last = c.last; } else open.items.push(c);
        }
      } else state.queue.push({ id: randomUUID(), items: clean });
      state.queue = state.queue.slice(-50);
      await save();
    },
    async send() {
      await load();
      const batch = state.queue[0];
      if (!state.enabled || !batch) return { ok: false, error: 'Nothing to send.' };
      if (state.lastSent && now() - state.lastSent < HOUR) return { ok: false, error: 'Only one send each hour. It will wait.' };
      if ((await login()) !== state.owner) return pause('The signed-in account changed.');
      const why = await repoIsPrivateAndWritable(state.repo);
      if (why) return pause(why);
      batch.tried = true;
      await save();
      const path = `repos/${state.repo}/contents/problems/${batch.id}.json`;
      const content = Buffer.from(`${JSON.stringify({ batch: batch.id, items: batch.items }, null, 2)}\n`).toString('base64');
      const readBack = async () => { const r = await gh(['api', path, '--jq', '.content']); return r.ok && r.output.replace(/\s/g, '') === content; };
      if (!(await readBack())) {
        const put = await gh(['api', '--method', 'PUT', path, '--input', '-'], JSON.stringify({ message: `Problem counts ${batch.id}`, content }));
        if (!put.ok && !(await readBack())) return { ok: false, error: put.error };
        if (!(await readBack())) return { ok: false, error: 'The sent file could not be read back.' };
      }
      state.queue.shift();
      state.lastSent = now();
      state.paused = undefined;
      await save();
      return { ok: true };
    },
    async clear() { await load(); state.queue = []; await save(); },
  };
}
