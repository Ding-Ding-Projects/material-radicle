// Talks to an Ollama that is already on this computer. It never installs or starts one, and it only
// ever reaches the address in OLLAMA_URL (this computer unless the owner set another).
import os from 'node:os';
import { execFile } from 'node:child_process';

const MODEL = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*){0,3}(:[a-z0-9._-]+)?$/i;
const TEXT_LIMIT = 200_000;

export function createOllama({ url = process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434', fetcher = fetch } = {}) {
  const downloads = new Map();
  const chats = new Map();
  let nextChat = 0;

  async function call(path, body, method = body ? 'POST' : 'GET', signal = AbortSignal.timeout(10_000)) {
    let res;
    try { res = await fetcher(`${url}${path}`, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, signal }); }
    catch (e) { throw new Error(e.name === 'AbortError' ? 'Stopped.' : `Ollama did not answer at ${url}.`); }
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `Ollama answered ${res.status}.`);
    return res;
  }

  /** Reads one JSON object per line. */
  async function lines(res, each) {
    let rest = '';
    const decoder = new TextDecoder();
    for await (const chunk of res.body) {
      rest += decoder.decode(chunk, { stream: true });
      const parts = rest.split('\n');
      rest = parts.pop();
      for (const p of parts) if (p.trim()) each(JSON.parse(p));
    }
    if (rest.trim()) each(JSON.parse(rest));
  }

  const installed = () => new Promise((ok) => execFile('ollama', ['--version'], { timeout: 5000, windowsHide: true }, (e) => ok(!e)));
  const computer = () => ({ memory: os.totalmem(), free: os.freemem(), threads: os.cpus().length });
  const needModel = (name) => { if (typeof name !== 'string' || name.length > 120 || !MODEL.test(name)) throw new Error('That is not a model name.'); return name; };

  async function status() {
    try {
      const [version, tags, ps] = await Promise.all(['/api/version', '/api/tags', '/api/ps'].map(async (p) => (await call(p)).json()));
      return {
        running: true, installed: true, url, version: String(version.version ?? ''), computer: computer(),
        models: (tags.models ?? []).map((m) => ({ name: m.name, size: m.size, modified: m.modified_at, params: m.details?.parameter_size ?? '' })),
        loaded: (ps.models ?? []).map((m) => ({ name: m.name, size: m.size, graphics: m.size_vram ?? 0, until: m.expires_at })),
      };
    } catch (e) {
      return { running: false, installed: await installed(), url, error: e.message, computer: computer(), models: [], loaded: [] };
    }
  }

  function pull(name) {
    needModel(name);
    if (downloads.get(name)?.state === 'running') return;
    if ([...downloads.values()].filter((d) => d.state === 'running').length >= 3) throw new Error('Three downloads are already running.');
    const d = { name, state: 'running', step: 'Starting', done: 0, total: 0, error: '', stop: new AbortController() };
    downloads.set(name, d);
    call('/api/pull', { model: name, stream: true }, 'POST', d.stop.signal)
      .then((res) => lines(res, (l) => {
        if (l.error) throw new Error(l.error);
        d.step = String(l.status ?? d.step);
        if (l.total) { d.total = l.total; d.done = l.completed ?? 0; }
      }))
      .then(() => { if (d.step !== 'success') throw new Error('The download ended early.'); d.state = 'done'; })
      .catch((e) => { d.state = d.stop.signal.aborted ? 'stopped' : 'failed'; d.error = d.state === 'failed' ? e.message : ''; });
  }

  function chat(model, messages) {
    needModel(model);
    const clean = (Array.isArray(messages) ? messages : []).slice(-60).filter((m) => ['user', 'assistant', 'system'].includes(m?.role) && typeof m.content === 'string').map((m) => ({ role: m.role, content: m.content }));
    if (!clean.length) throw new Error('Write a message first.');
    for (const [id, c] of chats) if (c.done) chats.delete(id);
    if (chats.size >= 4) throw new Error('Four answers are already being written.');
    const id = ++nextChat;
    const c = { text: '', done: false, error: '', tokens: 0, ms: 0, stop: new AbortController() };
    chats.set(id, c);
    call('/api/chat', { model, messages: clean, stream: true }, 'POST', c.stop.signal)
      .then((res) => lines(res, (l) => {
        if (l.error) throw new Error(l.error);
        c.text += l.message?.content ?? '';
        if (l.done) { c.tokens = l.eval_count ?? 0; c.ms = Math.round((l.eval_duration ?? 0) / 1e6); }
        if (c.text.length > TEXT_LIMIT) c.stop.abort();
      }))
      .catch((e) => { if (!c.stop.signal.aborted) c.error = e.message; })
      .finally(() => { c.done = true; });
    return { id };
  }

  async function run(op) {
    const ok = (value = {}) => ({ ok: true, output: JSON.stringify(value) });
    try {
      switch (op.op) {
        case 'ollama-status': return ok(await status());
        case 'ollama-downloads': return ok([...downloads.values()].map(({ stop, ...d }) => d));
        case 'ollama-pull': pull(op.name); return ok();
        case 'ollama-cancel': downloads.get(op.name)?.stop.abort(); return ok();
        case 'ollama-clear': if (downloads.get(op.name)?.state !== 'running') downloads.delete(op.name); return ok();
        case 'ollama-delete': await call('/api/delete', { model: needModel(op.name) }, 'DELETE'); return ok();
        case 'ollama-unload': await call('/api/generate', { model: needModel(op.name), keep_alive: 0 }); return ok();
        case 'ollama-chat': return ok(chat(op.model, op.messages));
        case 'ollama-chat-poll': {
          const c = chats.get(op.id);
          if (!c) return { ok: false, output: '', error: 'That answer is no longer kept.' };
          const { stop, ...rest } = c;
          return ok(rest);
        }
        case 'ollama-chat-stop': chats.get(op.id)?.stop.abort(); return ok();
        default: return { ok: false, output: '', error: 'That action is not allowed.' };
      }
    } catch (e) {
      return { ok: false, output: '', error: e.message };
    }
  }

  return { run };
}

let shared;
export const runOllama = (op) => (shared ??= createOllama()).run(op);
