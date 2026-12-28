// The extension manager, and the button that runs extensions from an editor.
import { zh } from '../cantonese';
import { nothing, TemplateResult } from 'lit';
import { html } from '../words';
import { t, tf } from '../i18n';
import { btn, toggle } from '../c';
import { dialog, confirm, toast, record, formatTime } from '../ui';
import { load, refresh } from '../load';
import { runBridge, canGit, WHY_NO_GIT } from '../bridge';
import { registerDemo } from '../demo-bridge';
import { newSearch, searchBox, filterBy } from '../regex/search-box';
import { pathField } from '../pathfield';

export interface Extension { id: string; name?: string; version?: string; description?: string; hooks?: string[]; permissions?: string[]; added?: string[]; key?: string; state?: 'on' | 'off' | 'changed'; builtin?: boolean; error?: string }
export interface Listing { folder: string; master: boolean; extensions: Extension[]; runs: { at: number; id: string; hook: string; ok: boolean; error?: string }[] }
export interface HookResult { id: string; name: string; error?: string; answer?: Record<string, unknown> }

registerDemo('ext-list', () => JSON.stringify({
  folder: 'material-radicle-extensions', master: true, runs: [],
  extensions: [
    { id: 'release-notes', name: 'Release notes', version: '1.0.0', description: 'Sorts recent commit subjects into a release note.', hooks: ['repo.commits'], permissions: ['history.read'], state: 'off', builtin: true, key: 'demo' },
    { id: 'commit-check', name: 'Commit message check', version: '1.0.0', description: 'Points out a long first line or a missing empty second line.', hooks: ['commit.message'], permissions: ['commit.read'], state: 'on', builtin: true, key: 'demo' },
  ],
}));

async function send(op: { op: `ext-${string}`; [k: string]: unknown }): Promise<unknown> {
  const r = await runBridge(op);
  if (!r.ok) { toast(r.error ?? t('ext.failed'), { tone: 'error', timeout: 10000 }); return undefined; }
  return JSON.parse(r.output || '{}');
}

async function change(op: { op: `ext-${string}`; [k: string]: unknown }, what: string): Promise<boolean> {
  const ok = (await send(op)) !== undefined;
  if (ok) record('extension', what);
  refresh('ext:');
  return ok;
}

/** The question asked before a new or changed extension may run. Resolves to whether it was allowed. */
export async function consent(x: Extension): Promise<boolean> {
  const added = new Set(x.added ?? []);
  const body = html`<p>${x.builtin ? zh(x.description) : x.description}</p><p><strong>${t('ext.may')}</strong></p>
    <ul>${(x.permissions ?? []).map((p) => html`<li>${t(`ext.permission.${p}`)}${added.has(p) ? html` <em>(${t('ext.new')})</em>` : nothing}</li>`)}</ul>
    <p>${t('ext.never')}</p><p>${t('ext.program')}</p>`;
  return (await dialog(tf(x.state === 'changed' ? 'ext.allowAgain' : 'ext.allow', { name: x.name ?? x.id }), body,
    [{ label: t('ext.dontAllow'), value: 'cancel' }, { label: t('ext.allowButton'), value: 'ok', primary: true }], 'confirm')) === 'ok';
}

async function toggleExtension(x: Extension, on: boolean): Promise<void> {
  if (!on) await change({ op: 'ext-off', id: x.id }, `${x.id} off`);
  else if (await consent(x)) await change({ op: 'ext-allow', id: x.id, key: x.key }, `${x.id} allowed`);
  else refresh('ext:');
}

const search = newSearch();
let folder = '';

function card(x: Extension): TemplateResult {
  if (x.error) return html`<li class="ext-card bad"><h3>${x.id}</h3><p role="alert">${x.error}</p>
    ${btn(t('ext.remove'), () => void remove(x), { kind: 'text', icon: 'delete' })}</li>`;
  return html`<li class="ext-card">
    <h3>${x.builtin ? zh(x.name) : x.name} <small>${x.version}${x.builtin ? ` · ${t('ext.builtin')}` : ''}</small></h3>
    <p>${x.builtin ? zh(x.description) : x.description}</p>
    <p class="help">${t('ext.adds')}: ${(x.hooks ?? []).map((h) => t(`ext.hook.${h}`)).join(', ')}</p>
    <p class="help">${t('ext.may')}: ${(x.permissions ?? []).map((p) => t(`ext.permission.${p}`)).join(', ') || t('ext.nothing')}</p>
    ${x.state === 'changed' ? html`<p class="ext-changed" role="status">${t('ext.changed')}</p>` : nothing}
    <div class="row">${toggle(tf('ext.on', { name: x.name ?? x.id }), x.state === 'on', (on) => void toggleExtension(x, on))}
      ${btn(t('ext.remove'), () => void remove(x), { kind: 'text', icon: 'delete' })}</div></li>`;
}

async function remove(x: Extension): Promise<void> {
  if (await confirm(tf('ext.removeAsk', { name: x.name ?? x.id }), t('ext.removeBody'), t('ext.remove'))) await change({ op: 'ext-remove', id: x.id }, `${x.id} removed`);
}

async function add(listing: Listing, update: () => void): Promise<void> {
  const r = await runBridge({ op: 'ext-add', folder });
  if (!r.ok && /already there/.test(r.error ?? '') && (await confirm(t('ext.replaceAsk'), r.error!, t('ext.replace')))) {
    await change({ op: 'ext-add', folder, replace: true }, `${folder} replaced`);
  } else if (!r.ok) toast(r.error ?? t('ext.failed'), { tone: 'error' });
  else { record('extension', `${folder} added`); folder = ''; refresh('ext:'); }
  update();
}

export function extensionsView(update: () => void): TemplateResult {
  const head = html`<h1 class="md-typescale-headline-large">${t('nav.extensions')}</h1><p class="muted">${t('ext.about')}</p>`;
  if (!canGit()) return html`${head}<p role="status">${WHY_NO_GIT}</p>`;
  return html`${head}${load('ext:list', async () => {
    const r = await runBridge({ op: 'ext-list' });
    return r.ok ? (JSON.parse(r.output) as Listing) : { error: r.error ?? t('ext.failed') };
  }, (a: Listing | { error: string }) => {
    if ('error' in a) return html`<p role="alert">${a.error}</p>${btn(t('ext.reload'), () => refresh('ext:'), { kind: 'tonal', icon: 'refresh' })}`;
    const found = filterBy(search, a.extensions, (x) => `${x.id} ${x.name} ${x.description} ${x.hooks?.join(' ')} ${x.permissions?.join(' ')}`, update);
    return html`
      ${toggle(t('ext.master'), a.master, (on) => void change({ op: 'ext-master', on }, `all ${on ? 'on' : 'off'}`), t('ext.master.help'))}
      ${searchBox({ label: t('ext.search'), state: search, onChange: update, id: 'ext-search' })}
      <ul class="ext-list">${found.items.map(card)}</ul>
      <p class="muted" role="status">${found.pending ? t('regex.running') : found.items.length ? '' : t('command.none')}</p>
      <h2 class="md-typescale-title-large">${t('ext.addTitle')}</h2>
      <div class="row">${pathField({ id: 'ext-folder', label: t('ext.folder'), value: folder, kind: 'folder', within: '', onChange: (v) => { folder = v.trim(); update(); }, update })}
        ${btn(t('ext.add'), () => void add(a, update), { important: true, icon: 'add', disabled: !folder, title: t('ext.folder.help') })}
        ${btn(t('ext.reload'), () => refresh('ext:'), { kind: 'text', icon: 'refresh' })}</div>
      <p class="help">${t('ext.folder.help')} ${tf('ext.lives', { folder: a.folder })}</p>
      <p><a href="https://github.com/Ding-Ding-Projects/material-radicle/blob/main/docs/extensions.md" target="_blank" rel="noreferrer">${t('ext.guide')}</a></p>
      <h2 class="md-typescale-title-large">${t('ext.runs')}</h2>
      ${a.runs.length ? html`<ul>${a.runs.map((r) => html`<li>${formatTime(r.at)}: ${r.id} (${t(`ext.hook.${r.hook}`)}) ${r.ok ? t('ext.ran') : r.error}</li>`)}</ul>` : html`<p class="muted">${t('ext.noRuns')}</p>`}`;
  })}`;
}

const answers = new Map<string, HookResult[]>();

/** Runs the allowed extensions of one hook on what an editor holds, and shows what they answered. */
export function extensionBar(hook: 'issue.new' | 'commit.message' | 'repo.commits', read: () => Record<string, unknown>, write: ((v: Record<string, unknown>) => void) | null, update: () => void): TemplateResult {
  const run = async () => {
    const out = (await send({ op: 'ext-run', hook, input: read() })) as { results: HookResult[] } | undefined;
    if (!out) return;
    answers.set(hook, out.results);
    record('extension', `ran ${hook}`);
    const change_ = Object.assign({}, ...out.results.map((r) => r.answer ?? {}));
    delete change_.notes;
    delete change_.text;
    if (write && Object.keys(change_).length) write(change_);
    update();
  };
  const results = answers.get(hook);
  return html`<div class="ext-bar">${btn(t(`ext.run.${hook}`), () => void run(), { kind: 'outlined', icon: 'extension' })}
    <a href="#/extensions">${t('ext.manage')}</a>
    <div role="status">${results ? (results.length ? results.map((r) => html`<div><strong>${r.name}</strong>: ${r.error ?? nothing}
      ${(r.answer?.notes as string[] | undefined)?.map((n) => html`<div>${n}</div>`)}
      ${typeof r.answer?.text === 'string' ? html`<pre class="cli-output">${r.answer.text}</pre>` : nothing}
      ${!r.error && !r.answer?.notes && r.answer?.text === undefined ? t('ext.ran') : nothing}</div>`) : html`<p class="muted">${t('ext.noneOn')}</p>`) : nothing}</div></div>`;
}
