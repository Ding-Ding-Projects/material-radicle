// The API client page. Module state holds what is open; collections and history are saved.
import { zh } from '../../../cantonese';
import { nothing, TemplateResult } from 'lit';
import { live } from 'lit/directives/live.js';
import { html } from '../../../words';
import { t, tf } from '../../../i18n';
import { btn, iconBtn, select, textField, icon } from '../../../c';
import { pageHeader, empty } from '../../parts';
import { searchBox, newSearch, matcher } from '../../search';
import { confirm, copy, formatTime, toast, record } from '../../../ui';
import { download } from '../../../exports';
import { askBridge } from '../../../bridge';
import { apiBase } from '../../../api';
import { go } from '../../../router';
import { buildRequest, METHODS, type RequestSpec, type Row } from '../../../../../server/src/api-build.mjs';
import { loadData, saveData, collectionAt, itemAt, toSpec, fromSpec, variables, HOST_COLLECTION, SCHEMA, type Data, type PmItem, type Check, type Collection } from './store';
import { sendRequest, runCheck, hasHost, type Outcome } from './send';
import { importCollection, exportCollection, secretsIn, IMPORT_LIMIT } from './exchange';
import { LANGUAGES } from './snippets';
import { livePage } from './live';
import { mockAnswer, runScript, saveExample, scriptOf, setScript, examplesOf, type ScriptKind, type ScriptResult } from './scripts';

const SECTIONS = [['requests', 'send'], ['live', 'cable'], ['variables', 'data_object'], ['runs', 'playlist_play'], ['share', 'swap_horiz'], ['docs', 'article'], ['history', 'history'], ['allowed', 'shield']] as const;
type Part = 'params' | 'auth' | 'headers' | 'body' | 'checks' | 'scripts';

interface Open { c: number; path: number[]; spec: RequestSpec; part: Part; outcome?: Outcome; busy: boolean; code: boolean; pre?: ScriptResult; post?: ScriptResult; mocked?: boolean }
let mockMode = false;
let open: Open | null = null;
let started = false;
let language = 'curl';
const search = newSearch();
let settingsState: { allowed: string[]; secrets: string[]; error?: string } | null = null;
let settingsAsked = false;
let draw: () => void = () => {};

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
/** The collection that ships with the app is translated; a person's own names are never touched. */
const builtIn = (s: string, shipped: boolean) => (shipped ? zh(s) : s);
const env = (d: Data) => d.environments.find((e) => e.name === d.env);
const hostBase = () => apiBase() || location.origin;
const vars = (d: Data, c: number) => variables(collectionAt(d, c), env(d), hostBase());
const change = (work: (d: Data) => void) => { const d = loadData(); work(d); saveData(d); draw(); };

function select_(c: number, path: number[]): void {
  const item = itemAt(collectionAt(loadData(), c), path);
  if (!item || item.item) return;
  open = { c, path, spec: toSpec(item), part: 'params', busy: false, code: false };
  draw();
}

/** Keeps an edit. The host's own collection is read only, so there it lasts only while it is open. */
function edit(work: (spec: RequestSpec) => void): void {
  if (!open) return;
  work(open.spec);
  if (open.c >= 0) change((d) => { const item = itemAt(d.collections[open!.c], open!.path); if (item) fromSpec(item, open!.spec); });
  else draw();
}

const listAt = (col: Collection, path: number[]): PmItem[] => (path.length ? itemAt(col, path)!.item! : col.item);

function addCollection(): void {
  change((d) => { d.collections.push({ info: { name: `${t('api.newCollection')} ${d.collections.length + 1}`, schema: SCHEMA }, item: [{ name: t('api.untitled'), request: { method: 'GET', url: { raw: '' }, header: [] } }] }); });
  select_(loadData().collections.length - 1, [0]);
}
function addItem(c: number, path: number[], folder: boolean): void {
  let index = 0;
  change((d) => {
    const list = listAt(d.collections[c], path);
    index = list.push(folder ? { name: t('api.newFolder'), item: [] } : { name: t('api.untitled'), request: { method: 'GET', url: { raw: '' }, header: [] } }) - 1;
  });
  if (!folder) select_(c, [...path, index]);
}
async function removeAt(c: number, path: number[]): Promise<void> {
  const col = loadData().collections[c];
  const name = path.length ? itemAt(col, path)!.name : col.info.name;
  if (!(await confirm(tf('api.delete.title', { name }), t('api.delete.body'), t('api.delete')))) return;
  change((d) => {
    if (!path.length) d.collections.splice(c, 1);
    else listAt(d.collections[c], path.slice(0, -1)).splice(path[path.length - 1], 1);
  });
  open = null;
  record('api', `deleted ${name}`);
  draw();
}
function copyCollection(c: number): void {
  change((d) => {
    const col = clone(collectionAt(d, c)!);
    col.info = { ...col.info, name: tf('api.copyOf', { name: col.info.name }) };
    delete col.info._postman_id;
    d.collections.push(col);
  });
  if (open) select_(loadData().collections.length - 1, open.c === c ? open.path : [0]);
}

// ---------- requests ----------

const methodTag = (m: string) => html`<span class="verb verb-${m.toLowerCase()}">${m === 'DELETE' ? 'DEL' : m}</span>`;

function tree(d: Data): TemplateResult {
  const m = matcher(search);
  const node = (c: number, item: PmItem, path: number[]): TemplateResult | typeof nothing => {
    if (item.item) {
      const inside = item.item.map((x, i) => node(c, x, [...path, i])).filter((x) => x !== nothing);
      if (search.text && !inside.length) return nothing;
      return html`<li><details ?open=${Boolean(search.text) || (open?.c === c && path.every((p, i) => open!.path[i] === p))}>
        <summary><span data-user-text>${builtIn(item.name, c < 0)}</span><small>${item.item.length}</small></summary>
        <ul>${inside}</ul>${c < 0 ? nothing : folderTools(c, path)}</details></li>`;
    }
    const spec = toSpec(item);
    if (!m.test(`${item.name} ${spec.url}`)) return nothing;
    const on = open?.c === c && open.path.join('.') === path.join('.');
    return html`<li><button type="button" class="api-leaf" aria-current=${on ? 'true' : 'false'} @click=${() => select_(c, path)}>${methodTag(spec.method)}<span data-user-text>${builtIn(item.name, c < 0)}</span></button></li>`;
  };
  const root = (col: Collection, c: number) => html`<li><details ?open=${Boolean(search.text) || open?.c === c || (c >= 0 && d.collections.length === 1)}>
    <summary><strong data-user-text>${builtIn(col.info.name, c < 0)}</strong>${c < 0 ? html`<small>${t('api.readOnly')}</small>` : nothing}</summary>
    <ul>${col.item.map((x, i) => node(c, x, [i]))}</ul>
    ${c < 0 ? btn(t('api.makeCopy'), () => copyCollection(-1), { kind: 'text', icon: 'content_copy' }) : folderTools(c, [])}</details></li>`;
  return html`<aside class="card api-tree" aria-label=${t('api.collections')}>
    <div class="api-tree-head"><h2>${t('api.collections')}</h2>${btn(t('api.newCollection'), addCollection, { kind: 'text', icon: 'add' })}</div>
    ${searchBox(t('api.find'), search, draw)}
    <ul class="api-list">${root(HOST_COLLECTION, -1)}${d.collections.map(root)}</ul></aside>`;
}
const folderTools = (c: number, path: number[]) => html`<div class="api-folder-tools">
  ${iconBtn('add', t('api.newRequest'), () => addItem(c, path, false))}
  ${iconBtn('create_new_folder', t('api.newFolder'), () => addItem(c, path, true))}
  ${iconBtn('delete', t('api.delete'), () => void removeAt(c, path))}</div>`;

function rows(list: Row[], commit: (next: Row[]) => void): TemplateResult {
  const set = (i: number, patch: Partial<Row>) => { const next = clone(list); next[i] = { ...next[i], ...patch }; commit(next); };
  return html`<ul class="kv">${list.map((r, i) => html`<li>
      <input type="checkbox" aria-label=${t('api.use')} .checked=${r.on !== false} @change=${(e: Event) => set(i, { on: (e.target as HTMLInputElement).checked })}>
      <input aria-label=${t('api.key')} placeholder=${t('api.key')} .value=${live(r.key)} @input=${(e: Event) => set(i, { key: (e.target as HTMLInputElement).value })}>
      <input aria-label=${t('api.value')} placeholder=${t('api.value')} .value=${live(r.value)} @input=${(e: Event) => set(i, { value: (e.target as HTMLInputElement).value })}>
      ${iconBtn('close', t('api.removeRow'), () => commit(list.filter((_x, j) => j !== i)))}</li>`)}</ul>
    ${btn(t('api.addRow'), () => commit([...list, { key: '', value: '', on: true }]), { kind: 'text', icon: 'add' })}`;
}

function authPart(spec: RequestSpec): TemplateResult {
  const a = spec.auth ?? { type: 'none' as const };
  const field = (key: 'token' | 'username' | 'password' | 'key' | 'value', label: string) => textField(t(label), a[key] ?? '', (v) => edit((s) => { s.auth = { ...s.auth!, [key]: v }; }));
  return html`${select(t('api.auth.type'), a.type, (['none', 'bearer', 'basic', 'apikey'] as const).map((k) => [k, t(`api.auth.${k}`)]), (v) => edit((s) => { s.auth = { type: v as typeof a.type }; }))}
    ${a.type === 'bearer' ? field('token', 'api.auth.token') : nothing}
    ${a.type === 'basic' ? html`${field('username', 'api.auth.username')}${field('password', 'api.auth.password')}` : nothing}
    ${a.type === 'apikey' ? html`${field('key', 'api.key')}${field('value', 'api.value')}${select(t('api.auth.in'), a.in ?? 'header', [['header', t('api.auth.in.header')], ['query', t('api.auth.in.query')]], (v) => edit((s) => { s.auth = { ...s.auth!, in: v as 'header' | 'query' }; }))}` : nothing}
    ${a.type === 'none' ? nothing : html`<p class="muted">${t('api.auth.tip')}</p>`}`;
}

function bodyPart(spec: RequestSpec): TemplateResult {
  const b = spec.body ?? { mode: 'none' as const };
  return html`${select(t('api.body.mode'), b.mode, (['none', 'json', 'text', 'form'] as const).map((k) => [k, t(`api.body.${k}`)]), (v) => edit((s) => { s.body = { ...s.body, mode: v as typeof b.mode }; }))}
    ${b.mode === 'json' || b.mode === 'text' ? html`<textarea class="api-body" aria-label=${t('api.body.text.label')} rows="8" spellcheck="false" .value=${live(b.text ?? '')} @input=${(e: Event) => edit((s) => { s.body = { ...s.body!, text: (e.target as HTMLTextAreaElement).value }; })}></textarea>` : nothing}
    ${b.mode === 'form' ? rows(b.form ?? [], (next) => edit((s) => { s.body = { ...s.body!, form: next }; })) : nothing}`;
}

const checksOf = (item: PmItem | undefined): Check[] => (Array.isArray(item?.['x-checks']) ? item!['x-checks']! : []).filter(Boolean).map((c) => ({ ...c, value: String(c.value ?? '') }));
function checksPart(d: Data): TemplateResult {
  const item = itemAt(collectionAt(d, open!.c), open!.path);
  const list = checksOf(item);
  const readOnly = open!.c < 0;
  const commit = (next: Check[]) => change((data) => { const i = itemAt(data.collections[open!.c], open!.path); if (i) i['x-checks'] = next; });
  const set = (i: number, patch: Partial<Check>) => { const next = clone(list); next[i] = { ...next[i], ...patch }; commit(next); };
  return html`${item?.event?.length ? html`<p class="notice">${icon('block')}<span>${t('api.scripts.off')}</span></p>` : nothing}
    ${list.length ? nothing : html`<p class="muted">${t('api.check.none')}</p>`}
    <ul class="checks">${list.map((c, i) => html`<li>
      ${select(t('api.check.kind'), c.kind, (['status', 'contains', 'json', 'time'] as const).map((k) => [k, t(`api.check.${k}`)]), (v) => set(i, { kind: v as Check['kind'] }))}
      ${c.kind === 'json' ? textField(t('api.check.path'), c.path ?? '', (v) => set(i, { path: v })) : nothing}
      ${textField(t('api.value'), c.value, (v) => set(i, { value: v }))}
      ${iconBtn('close', t('api.removeRow'), () => commit(list.filter((_x, j) => j !== i)))}</li>`)}</ul>
    ${readOnly ? nothing : btn(t('api.check.add'), () => commit([...list, { kind: 'status', value: '200' }]), { kind: 'text', icon: 'add' })}`;
}

async function send(): Promise<void> {
  const mine = open;
  if (!mine || mine.busy) return;
  mine.busy = true; mine.outcome = undefined; mine.pre = undefined; mine.post = undefined; mine.mocked = false; draw();
  const d = loadData();
  const item = itemAt(collectionAt(d, mine.c), mine.path);
  let v = vars(d, mine.c);
  const req = () => { const b = buildRequest(clone(mine.spec), v) as { url: string; headers: Record<string, string> }; return { method: mine.spec.method, url: b.url, headers: Object.entries(b.headers ?? {}) as [string, string][] }; };
  // The pre-request script may set variables, which then fill in the request.
  const pre = scriptOf(item, 'prerequest');
  if (pre) { mine.pre = await runScript(pre, { vars: v, request: req() }); keepVars(v, mine.pre.vars); v = mine.pre.vars; }
  const mock = mockMode ? mockAnswer(item, mine.spec.method) : null;
  mine.mocked = Boolean(mock);
  mine.outcome = mock ? { answer: mock } : mockMode ? { error: t('api.mock.none') } : await sendRequest(clone(mine.spec), v);
  const testCode = scriptOf(item, 'test');
  if (testCode && mine.outcome.answer) { mine.post = await runScript(testCode, { vars: v, request: req(), response: mine.outcome.answer }); keepVars(v, mine.post.vars); }
  mine.busy = false;
  const { answer, error } = mine.outcome;
  // The address is kept as written, so a variable's value never reaches the history.
  change((data) => { data.history.unshift({ at: Date.now(), name: item?.name ?? '', method: mine.spec.method, url: mine.spec.url, status: answer?.status ?? 0, ms: answer?.ms ?? 0, error: answer ? undefined : error }); });
}

/** Variables a script set or changed are kept in the chosen environment (or a new "Scripts" one). */
function keepVars(before: Record<string, string>, after: Record<string, string>): void {
  const changed = Object.entries(after).filter(([k, val]) => before[k] !== val);
  const gone = Object.keys(before).filter((k) => !(k in after));
  if (!changed.length && !gone.length) return;
  change((data) => {
    let e = data.environments.find((x) => x.name === data.env);
    if (!e) { e = { name: 'Scripts', vars: [] }; data.environments.push(e); data.env = e.name; }
    for (const [k, val] of changed) { const row = e.vars.find((r) => r.key === k); if (row) row.value = val; else e.vars.push({ key: k, value: val, on: true } as Row); }
    e.vars = e.vars.filter((r) => !gone.includes(r.key));
  });
}

function scriptsPart(d: Data): TemplateResult {
  const item = itemAt(collectionAt(d, open!.c), open!.path);
  const area = (kind: ScriptKind, label: string) => html`<label class="api-script"><span>${label}</span>
    <textarea spellcheck="false" rows="6" ?readonly=${open!.c < 0} .value=${live(scriptOf(item, kind))} @change=${(e: Event) => change((data) => { const i = itemAt(data.collections[open!.c], open!.path); if (i) setScript(i, kind, (e.target as HTMLTextAreaElement).value); })}></textarea></label>`;
  return html`<p class="help">${t('api.scripts.help')}</p>
    ${area('prerequest', t('api.scripts.pre'))}${area('test', t('api.scripts.test'))}
    <pre class="api-pre">pm.environment.set('token', pm.response.json().token);
pm.test('status is 200', () => pm.response.to.have.status(200));</pre>`;
}

function scriptResults(): TemplateResult | typeof nothing {
  const all = [open!.pre, open!.post].filter(Boolean) as ScriptResult[];
  if (!all.length) return nothing;
  const tests = all.flatMap((r) => r.tests);
  const logs = all.flatMap((r) => r.logs);
  const errors = all.map((r) => r.error).filter(Boolean);
  return html`${tests.length ? html`<ul class="results">${tests.map((x) => verdict(x.passed, x.error ? `${x.name}: ${x.error}` : x.name))}</ul>` : nothing}
    ${errors.map((e) => html`<p class="error">${t('api.scripts.error')} ${e}</p>`)}
    ${logs.length ? html`<details><summary>${t('api.scripts.log')} (${logs.length})</summary><pre class="api-pre" data-user-text>${logs.join('\n')}</pre></details>` : nothing}`;
}

async function allowAndSend(address: string): Promise<void> {
  await askAllowed({ op: 'api-allow', address });
  await send();
}

function answerPanel(d: Data): TemplateResult {
  const o = open!.outcome;
  if (open!.busy) return html`<section class="card" aria-busy="true"><p role="status">${t('api.sending')}</p></section>`;
  if (!o) return html`<section class="card">${empty(t('api.answer.none'), 'mark_email_unread')}</section>`;
  if (!o.answer) {
    return html`<section class="card api-answer" role="alert"><p>${o.error}</p>${o.refused ? btn(tf('api.allow', { address: o.refused }), () => void allowAndSend(o.refused!), { kind: 'tonal', icon: 'shield' }) : nothing}</section>`;
  }
  const a = o.answer;
  const checks = checksOf(itemAt(collectionAt(d, open!.c), open!.path));
  let shown = a.body;
  if (shown.length < 500_000) { try { shown = JSON.stringify(JSON.parse(shown), null, 2); } catch { /* not JSON */ } }
  return html`<section class="card api-answer" aria-label=${t('api.answer')}>
    <p class="api-status" role="status"><span class="status-pill ${a.status < 300 ? 'ok' : a.status < 400 ? 'warn' : 'bad'}">${a.status} ${a.statusText}</span><span>${a.ms} ms</span><span>${size(a.size)}</span>${iconBtn('content_copy', t('api.answer.copy'), () => void copy(a.body, t('api.answer')))}</p>
    ${a.redirects.map((r) => html`<p class="muted">${tf('api.answer.redirect', { status: r.status, to: r.to })}</p>`)}
    ${checks.length ? html`<ul class="results">${checks.map((c) => verdict(runCheck(c, a), `${t(`api.check.${c.kind}`)} ${c.path ?? ''} ${c.value}`))}</ul>` : nothing}
    ${scriptResults()}
    ${open!.c >= 0 && !open!.mocked ? btn(t('api.mock.save'), () => change((data) => { const i = itemAt(data.collections[open!.c], open!.path); if (i) saveExample(i, a, open!.spec.method, open!.spec.url); toast(t('api.mock.saved')); }), { kind: 'text', icon: 'bookmark_add' }) : nothing}
    ${a.truncated ? html`<p class="muted">${t('api.answer.truncated')}</p>` : nothing}
    ${a.binary ? html`<p class="muted">${t('api.answer.binary')}</p>` : !a.body ? html`<p class="muted">${t('api.answer.empty')}</p>` : html`<pre class="api-pre" tabindex="0" data-user-text>${shown}</pre>`}
    <details><summary>${t('api.part.headers')} (${a.headers.length})</summary><dl class="api-headers">${a.headers.map(([k, v]) => html`<dt data-user-text>${k}</dt><dd data-user-text>${v}</dd>`)}</dl></details></section>`;
}
const verdict = (passed: boolean, what: string) => html`<li class=${passed ? 'ok' : 'bad'}>${icon(passed ? 'check_circle' : 'cancel')}<strong>${t(passed ? 'api.check.passed' : 'api.check.failed')}</strong> <span data-user-text>${what}</span></li>`;
export const size = (n: number) => (n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(1)} KB` : n < 1024 ** 3 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${(n / 1024 ** 3).toFixed(1)} GB`);

/** The request as code, with every secret left as its name. */
function codePanel(d: Data): TemplateResult {
  const built = buildRequest(open!.spec, Object.fromEntries(Object.entries(vars(d, open!.c)).filter(([k]) => !settingsState?.secrets.includes(k))));
  const make = LANGUAGES.find((l) => l[0] === language)![2];
  const text = make(built);
  return html`<section class="card">
    ${select(t('api.code.language'), language, LANGUAGES.map(([id, name]) => [id, name]), (v) => { language = v; draw(); })}
    <pre class="api-pre" tabindex="0" data-user-text>${text}</pre>
    <div class="row">${btn(t('api.code.copy'), () => void copy(text, t('api.code')), { kind: 'tonal', icon: 'content_copy' })}<span class="muted">${t('api.code.secrets')}</span></div></section>`;
}

function requestsPage(d: Data): TemplateResult {
  if (!open || !itemAt(collectionAt(d, open.c), open.path)) open = null;
  // The first visit opens the host's own repository list, so the page starts on real work.
  const first = HOST_COLLECTION.item.findIndex((i) => i.name === 'Repositories');
  if (!open && !started) open = { c: -1, path: [first, 0], spec: toSpec(HOST_COLLECTION.item[first].item![0]), part: 'params', busy: false, code: false };
  started = true;
  if (!open) return html`<div class="api-bench">${tree(d)}<div class="api-work">${empty(t('api.pick'), 'send', btn(t('api.newCollection'), addCollection, { kind: 'tonal', icon: 'add' }))}</div></div>`;
  const spec = open.spec;
  const item = itemAt(collectionAt(d, open.c), open.path)!;
  const counts: Record<Part, number> = { scripts: (scriptOf(item, 'prerequest') ? 1 : 0) + (scriptOf(item, 'test') ? 1 : 0), params: spec.params?.length ?? 0, auth: spec.auth && spec.auth.type !== 'none' ? 1 : 0, headers: spec.headers?.length ?? 0, body: spec.body && spec.body.mode !== 'none' ? 1 : 0, checks: checksOf(item).length };
  return html`<div class="api-bench">${tree(d)}<div class="api-work">
    <div class="api-title">${open.c < 0 ? html`<h2 data-user-text>${builtIn(item.name, true)}</h2><span class="status-pill">${t('api.readOnly')}</span>`
      : textField(t('api.name'), item.name, (v) => change((data) => { const i = itemAt(data.collections[open!.c], open!.path); if (i) i.name = v; }))}
      <span class="spacer"></span>
      ${open.c < 0 ? btn(t('api.makeCopy'), () => copyCollection(-1), { kind: 'text', icon: 'content_copy' }) : iconBtn('delete', t('api.delete'), () => void removeAt(open!.c, open!.path))}
      ${btn(t('api.code'), () => { open!.code = !open!.code; draw(); }, { kind: 'text', icon: 'code' })}</div>
    <form class="api-url" @submit=${(e: Event) => { e.preventDefault(); void send(); }}>
      ${select(t('api.method'), spec.method, METHODS.map((m) => [m, m]), (v) => edit((s) => { s.method = v; }))}
      <input class="api-address" aria-label=${t('api.address')} placeholder="https://" spellcheck="false" .value=${live(spec.url)} @input=${(e: Event) => edit((s) => { s.url = (e.target as HTMLInputElement).value; })}>
      ${btn(t('api.send'), () => void send(), { important: true, icon: 'send', disabled: open.busy })}
    </form>
    <p class="muted">${t(hasHost() ? 'api.viaHost' : 'api.viaBrowser')}
      <label class="api-mock"><input type="checkbox" .checked=${mockMode} @change=${(e: Event) => { mockMode = (e.target as HTMLInputElement).checked; draw(); }}> ${t('api.mock.use')} ${examplesOf(item).length ? html`<span class="count-pill">${examplesOf(item).length}</span>` : nothing}</label></p>
    ${open.code ? codePanel(d) : nothing}
    <div class="api-pair"><section class="card">
      <div class="part-tabs" role="group" aria-label=${t('api.title')}>${(['params', 'auth', 'headers', 'body', 'checks', 'scripts'] as Part[]).map((p) => html`<button type="button" aria-pressed=${String(open!.part === p)} @click=${() => { open!.part = p; draw(); }}>${t(`api.part.${p}`)}${counts[p] ? html` <span class="count-pill">${counts[p]}</span>` : nothing}</button>`)}</div>
      ${open.part === 'params' ? rows(spec.params ?? [], (next) => edit((s) => { s.params = next; }))
        : open.part === 'headers' ? rows(spec.headers ?? [], (next) => edit((s) => { s.headers = next; }))
          : open.part === 'auth' ? authPart(spec) : open.part === 'body' ? bodyPart(spec) : open.part === 'scripts' ? scriptsPart(d) : checksPart(d)}
    </section>
    ${answerPanel(d)}</div>
  </div></div>`;
}

// ---------- allowed addresses and secrets ----------

async function askAllowed(op: { op: 'api-settings' | 'api-allow' | 'api-disallow' | 'api-secret-set' | 'api-secret-delete'; [k: string]: unknown }): Promise<boolean> {
  try {
    const r = await askBridge(op);
    if (!r.ok) { if (op.op === 'api-settings') settingsState = { allowed: [], secrets: [], error: r.error }; else toast(r.error ?? '', { tone: 'error' }); draw(); return false; }
    settingsState = JSON.parse(r.output);
    if (op.op !== 'api-settings') record('api', `${op.op} ${op.address ?? op.name}`);
  } catch (e) { settingsState = { allowed: [], secrets: [], error: String(e) }; }
  draw();
  return true;
}
function needSettings(): void {
  if (settingsAsked || !hasHost()) return;
  settingsAsked = true;
  void askAllowed({ op: 'api-settings' });
}

let address = '';
function allowedPage(): TemplateResult {
  if (!hasHost()) return html`<section class="card">${empty(t('api.needHost'), 'lan', btn(t('nav.hosts'), () => go('connect'), { kind: 'tonal' }))}</section>`;
  const s = settingsState;
  const add = async () => { if (address && (await askAllowed({ op: 'api-allow', address }))) { address = ''; draw(); } };
  return html`<section class="card"><p class="muted">${t('api.allowed.about')}</p>
    <form class="api-add" @submit=${(e: Event) => { e.preventDefault(); void add(); }}>
      ${textField(t('api.address'), address, (v) => { address = v; }, { supporting: t('api.allowed.hint') })}${btn(t('api.allowed.add'), () => void add(), { icon: 'add' })}</form>
    ${s?.error ? html`<p role="alert">${s.error}</p>` : nothing}
    ${!s ? nothing : s.allowed.length ? html`<ul class="plain-list">${s.allowed.map((o) => html`<li><code>${o}</code>${iconBtn('delete', tf('api.allowed.remove', { address: o }), () => void askAllowed({ op: 'api-disallow', address: o }))}</li>`)}</ul>` : html`<p>${t('api.allowed.none')}</p>`}</section>`;
}

let secretName = '';
let secretValue = '';
function variablesPage(d: Data): TemplateResult {
  const e = env(d);
  const save = async () => { if (secretName && secretValue && (await askAllowed({ op: 'api-secret-set', name: secretName, value: secretValue }))) { secretName = ''; secretValue = ''; draw(); } };
  return html`<section class="card"><h2>${t('api.vars.title')}</h2><p class="muted">${t('api.vars.about')}</p>
      ${e ? html`${textField(t('api.name'), e.name, (v) => change((data) => { const x = env(data); if (x && v && !data.environments.some((y) => y.name === v)) { x.name = v; data.env = v; } }))}
        ${rows(e.vars, (next) => change((data) => { env(data)!.vars = next; }))}
        ${btn(t('api.delete'), () => void confirm(tf('api.delete.title', { name: e.name }), t('api.delete.body'), t('api.delete')).then((yes) => { if (yes) change((data) => { data.environments = data.environments.filter((x) => x.name !== e.name); data.env = ''; }); }), { kind: 'text', icon: 'delete' })}`
      : html`<p>${t('api.vars.none')}</p>`}
      ${btn(t('api.vars.new'), () => change((data) => { let n = 1; while (data.environments.some((x) => x.name === tf('api.vars.newName', { n }))) n++; data.environments.push({ name: tf('api.vars.newName', { n }), vars: [{ key: '', value: '', on: true }] }); data.env = tf('api.vars.newName', { n }); }), { kind: 'tonal', icon: 'add' })}</section>
    <section class="card"><h2>${t('api.secrets.title')}</h2><p class="muted">${t('api.secrets.about')}</p>
      ${!hasHost() ? html`<p>${t('api.needHost')}</p>` : html`
        ${settingsState?.secrets.length ? html`<ul class="plain-list">${settingsState.secrets.map((n) => html`<li><code>{{${n}}}</code>${iconBtn('delete', t('api.delete'), () => void askAllowed({ op: 'api-secret-delete', name: n }))}</li>`)}</ul>` : html`<p>${t('api.secrets.none')}</p>`}
        <form class="api-add" autocomplete="off" @submit=${(ev: Event) => { ev.preventDefault(); void save(); }}>
          ${textField(t('api.secrets.name'), secretName, (v) => { secretName = v; })}${textField(t('api.secrets.value'), secretValue, (v) => { secretValue = v; }, { type: 'password' })}
          ${btn(t('api.secrets.save'), () => void save(), { icon: 'lock' })}</form>`}</section>`;
}

// ---------- runs ----------

interface Result { name: string; method: string; status: number; ms: number; passed: boolean; unsent: boolean; checks: { what: string; passed: boolean }[]; error?: string }
let target = '-1';
let results: Result[] = [];
let running = false;
let stopped = false;

/** Every request under a collection ("2") or one of its folders ("2.0.1"), in order. */
export function requestsUnder(d: Data, key: string): PmItem[] {
  const [c, ...path] = key.split('.').map(Number);
  const col = collectionAt(d, c);
  if (!col) return [];
  const out: PmItem[] = [];
  const walk = (list: PmItem[]) => list.forEach((i) => (i.item ? walk(i.item) : out.push(i)));
  walk(path.length ? itemAt(col, path)?.item ?? [] : col.item);
  return out;
}

async function run(): Promise<void> {
  const d = loadData();
  const list = requestsUnder(d, target);
  const c = Number(target.split('.')[0]);
  results = []; running = true; stopped = false; draw();
  for (const item of list) {
    if (stopped) break;
    const spec = toSpec(item);
    const values = vars(d, c);
    // A request with no value for a variable is never sent, so it is not counted as a failed answer.
    const unsent = buildRequest(spec, values).missing.some((n) => !settingsState?.secrets.includes(n));
    const o = await sendRequest(spec, values);
    const checks = checksOf(item).map((k) => ({ what: `${t(`api.check.${k.kind}`)} ${k.path ?? ''} ${k.value}`, passed: Boolean(o.answer) && runCheck(k, o.answer!) }));
    const passed = Boolean(o.answer) && (checks.length ? checks.every((x) => x.passed) : o.answer!.status < 400);
    results.push({ name: item.name, method: spec.method, status: o.answer?.status ?? 0, ms: o.answer?.ms ?? 0, passed, unsent, checks: unsent ? [] : checks, error: o.error });
    draw();
  }
  running = false; draw();
}

function runsPage(d: Data): TemplateResult {
  const options: [string, string][] = [];
  const add = (col: Collection, c: number) => {
    options.push([String(c), col.info.name]);
    const walk = (list: PmItem[], path: number[], label: string) => list.forEach((i, n) => { if (i.item) { options.push([[c, ...path, n].join('.'), `${label} / ${i.name}`]); walk(i.item, [...path, n], `${label} / ${i.name}`); } });
    walk(col.item, [], col.info.name);
  };
  add(HOST_COLLECTION, -1);
  d.collections.forEach(add);
  if (!options.some((o) => o[0] === target)) target = '-1';
  const passed = results.filter((r) => r.passed).length;
  const unsent = results.filter((r) => r.unsent).length;
  return html`<section class="card"><div class="api-add">${select(t('api.runs.what'), target, options, (v) => { target = v; results = []; draw(); })}
      ${running ? btn(t('api.runs.stop'), () => { stopped = true; }, { kind: 'outlined', icon: 'stop' }) : btn(t('api.runs.start'), () => void run(), { icon: 'play_arrow' })}
      ${results.length && !running ? btn(t('api.runs.save'), () => download('api-run.json', `${JSON.stringify(results, null, 2)}\n`, 'application/json'), { kind: 'text', icon: 'download' }) : nothing}</div>
    ${results.length ? html`<p role="status">${tf('api.runs.summary', { passed, failed: results.length - passed - unsent, total: requestsUnder(d, target).length })}</p>${unsent ? html`<p class="muted">${tf('api.runs.unsent', { n: unsent })}</p>` : nothing}
      <ul class="run-list">${results.map((r) => html`<li class=${r.passed ? 'ok' : r.unsent ? 'unsent' : 'bad'}>${icon(r.passed ? 'check_circle' : r.unsent ? 'do_not_disturb_on' : 'cancel')}${methodTag(r.method)}<span data-user-text>${r.name}</span>${r.unsent ? html`<span class="status-pill">${t('api.runs.notSent')}</span>` : html`<span class="status-pill">${r.status || '—'}</span><small>${r.ms} ms</small>`}
        ${r.error ? html`<p>${r.error}</p>` : nothing}${r.checks.length ? html`<ul class="results">${r.checks.map((c) => verdict(c.passed, c.what))}</ul>` : nothing}</li>`)}</ul>`
      : html`<p class="muted">${t('api.runs.none')}</p>`}</section>`;
}

// ---------- import, export, documentation, history ----------

let imported = '';
let blocked: string[] = [];
async function importFile(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    if (file.size > IMPORT_LIMIT) throw new Error('large');
    const r = importCollection(await file.text());
    imported = tf('api.share.imported', { requests: r.requests, scripts: r.scripts });
    change((d) => { d.collections.push(r.collection); });
    record('api', `imported ${r.collection.info.name}`);
  } catch (err) {
    imported = t(`api.share.bad.${err instanceof Error && ['large', 'json', 'format'].includes(err.message) ? err.message : 'format'}`);
    draw();
  }
}
function exportOne(col: Collection): void {
  blocked = secretsIn(col);
  if (!blocked.length) download(`${col.info.name.replace(/[^\w-]+/g, '-')}.postman_collection.json`, exportCollection(col), 'application/json');
  draw();
}
function sharePage(d: Data): TemplateResult {
  return html`<section class="card"><h2>${t('api.share.import')}</h2><p class="muted">${t('api.share.import.about')}</p>
      <input type="file" class="api-file" accept=".json,application/json" aria-label=${t('api.share.import')} @change=${importFile}>
      ${imported ? html`<p role="status">${imported}</p>` : nothing}</section>
    <section class="card"><h2>${t('api.share.export')}</h2>
      ${blocked.length ? html`<div role="alert"><p>${t('api.share.blocked')}</p><ul>${blocked.map((b) => html`<li data-user-text>${b}</li>`)}</ul></div>` : nothing}
      <ul class="plain-list">${[HOST_COLLECTION, ...d.collections].map((col) => html`<li><span data-user-text>${col.info.name}</span>${btn(t('api.share.export'), () => exportOne(col), { kind: 'outlined', icon: 'download' })}</li>`)}</ul></section>`;
}

let documented = -1;
let withheld: string[] = [];
function saveDocs(col: Collection): void {
  withheld = secretsIn(col);
  if (!withheld.length) download(`${col.info.name.replace(/[^\w-]+/g, '-')}.md`, markdownOf(col), 'text/markdown');
  draw();
}
export function markdownOf(col: Collection): string {
  const out = [`# ${col.info.name}`, col.info.description ?? ''];
  const walk = (list: PmItem[], depth: number) => list.forEach((i) => {
    out.push(`${'#'.repeat(Math.min(6, depth))} ${i.name}`);
    if (i.item) { walk(i.item, depth + 1); return; }
    const r: any = i.request ?? {};
    out.push(`\`${r.method ?? 'GET'} ${toSpec(i).url}\``, typeof r.description === 'string' ? r.description : '');
  });
  walk(col.item, 2);
  return `${out.filter(Boolean).join('\n\n')}\n`;
}
function docsPage(d: Data): TemplateResult {
  if (documented >= d.collections.length) documented = -1;
  const col = collectionAt(d, documented)!;
  const walk = (list: PmItem[], depth: number): TemplateResult[] => list.map((i) => (i.item
    ? html`<section class="doc-folder"><h3 data-user-text>${builtIn(i.name, documented < 0)}</h3>${walk(i.item, depth + 1)}</section>`
    : html`<article><h4 data-user-text>${builtIn(i.name, documented < 0)}</h4><p class="doc-line">${methodTag(toSpec(i).method)}<code data-user-text>${toSpec(i).url}</code></p>${typeof i.request?.description === 'string' ? html`<p data-user-text>${builtIn(i.request.description, documented < 0)}</p>` : nothing}</article>`));
  return html`<section class="card"><div class="api-add">${select(t('api.collections'), String(documented), [['-1', zh(HOST_COLLECTION.info.name)], ...d.collections.map((c, i): [string, string] => [String(i), c.info.name])], (v) => { documented = Number(v); withheld = []; draw(); })}
      ${btn(t('api.docs.save'), () => saveDocs(col), { kind: 'outlined', icon: 'download' })}</div>
    ${withheld.length ? html`<div role="alert"><p>${t('api.share.blocked')}</p><ul>${withheld.map((b) => html`<li data-user-text>${b}</li>`)}</ul></div>` : nothing}
    <div class="api-docs"><p data-user-text>${builtIn(col.info.description ?? '', documented < 0)}</p>${walk(col.item, 2)}</div></section>`;
}

function historyPage(d: Data): TemplateResult {
  if (!d.history.length) return html`<section class="card">${empty(t('api.history.none'), 'history')}</section>`;
  return html`<section class="card">${btn(t('api.history.clear'), () => change((x) => { x.history = []; }), { kind: 'text', icon: 'delete_sweep' })}
    <ul class="run-list">${d.history.map((h) => html`<li class=${h.status && h.status < 400 ? 'ok' : 'bad'}>${methodTag(h.method)}<span data-user-text>${h.url || h.name}</span><span class="status-pill">${h.status || '—'}</span><small>${formatTime(h.at, { seconds: true })}</small>${h.error ? html`<p>${h.error}</p>` : nothing}</li>`)}</ul></section>`;
}

export function view(params: string[], redraw: () => void): TemplateResult {
  draw = redraw;
  const section = SECTIONS.find((s) => s[0] === params[0])?.[0] ?? 'requests';
  const d = loadData();
  if (section === 'allowed' || section === 'variables' || section === 'requests' || section === 'runs' || section === 'live') needSettings();
  const picker = select(t('api.environment'), d.env, [['', t('api.env.host')], ...d.environments.map((e): [string, string] => [e.name, e.name])], (v) => change((x) => { x.env = v; }));
  return html`${pageHeader(t('api.title'), t('api.subtitle'), picker)}
    <nav class="sub-tabs" aria-label=${t('api.sections')}>${SECTIONS.map(([id, ic]) => html`<a href="#/tools/api/${id}" class=${section === id ? 'active' : ''} aria-current=${section === id ? 'page' : 'false'}>${icon(ic)}${t(`api.tab.${id}`)}</a>`)}</nav>
    ${section === 'requests' ? requestsPage(d) : section === 'live' ? livePage(settingsState?.allowed ?? [], draw) : section === 'variables' ? variablesPage(d) : section === 'runs' ? runsPage(d) : section === 'share' ? sharePage(d) : section === 'docs' ? docsPage(d) : section === 'history' ? historyPage(d) : allowedPage()}`;
}
