// Local models with Ollama: what is there, getting more, and a chat that is not saved.
import { curious } from '../../../curious';
import { nothing, TemplateResult } from 'lit';
import { live } from 'lit/directives/live.js';
import { html } from '../../../words';
import { t, tf } from '../../../i18n';
import { btn, iconBtn, select, textField, icon } from '../../../c';
import { pageHeader, empty } from '../../parts';
import { searchBox, newSearch, matcher } from '../../search';
import { confirm, toast, record } from '../../../ui';
import { askBridge } from '../../../bridge';
import { go } from '../../../router';
import { hasHost } from '../api/send';
import { size } from '../api/view';

const SECTIONS = [['runtime', 'memory'], ['get', 'download'], ['chat', 'chat']] as const;
interface Model { name: string; size: number; params: string }
interface Status { running: boolean; installed: boolean; url: string; version?: string; error?: string; computer: { memory: number; free: number; threads: number }; models: Model[]; loaded: { name: string; size: number }[] }
interface Download { name: string; state: 'running' | 'done' | 'failed' | 'stopped'; step: string; done: number; total: number; error: string }
interface Turn { role: 'user' | 'assistant'; content: string; tokens?: number; ms?: number; error?: string }

let status: Status | null = null;
let failed = '';
let asked = false;
let downloads: Download[] = [];
let timer = 0;
let draw: () => void = () => {};
const search = newSearch();

async function ask<T>(op: { op: `ollama-${string}`; [k: string]: unknown }): Promise<T | undefined> {
  try {
    const r = await askBridge(op);
    if (!r.ok) { toast(r.error ?? '', { tone: 'error' }); return undefined; }
    return JSON.parse(r.output) as T;
  } catch (e) { toast(e instanceof Error ? e.message : String(e), { tone: 'error' }); return undefined; }
}
async function refresh(): Promise<void> {
  asked = true;
  try {
    const r = await askBridge({ op: 'ollama-status' });
    if (r.ok) { status = JSON.parse(r.output); failed = ''; } else failed = r.error ?? '';
  } catch (e) { failed = String(e); }
  draw();
}
/** Asks about downloads while one is running and this page is open. */
async function watchDownloads(): Promise<void> {
  clearTimeout(timer);
  const next = await ask<Download[]>({ op: 'ollama-downloads' });
  if (!next) return;
  const finished = downloads.some((d) => d.state === 'running' && next.find((n) => n.name === d.name)?.state === 'done');
  downloads = next;
  draw();
  if (finished) void refresh();
  if (next.some((d) => d.state === 'running') && location.hash.startsWith('#/tools/models')) timer = window.setTimeout(() => void watchDownloads(), 1000);
}

const fit = (m: Model) => {
  const share = m.size / (status?.computer.memory || 1);
  const [cls, key] = share < 0.5 ? ['ok', 'well'] : share < 0.9 ? ['warn', 'tight'] : ['bad', 'no'];
  return html`<span class="status-pill ${cls}">${t(`models.fit.${key}`)}</span>`;
};

async function remove(name: string): Promise<void> {
  if (!(await confirm(tf('models.remove.title', { name }), t('models.remove.body'), t('api.delete')))) return;
  if (await ask({ op: 'ollama-delete', name })) { record('models', `removed ${name}`); await refresh(); }
}

function runtime(s: Status): TemplateResult {
  const m = matcher(search);
  const state = s.running ? 'running' : s.installed ? 'stopped' : 'missing';
  return html`<section class="card model-state"><h2>${icon(s.running ? 'check_circle' : 'error')} ${t(`models.${state}`)}</h2>
      <p class="muted">${s.running ? tf('models.version', { version: s.version ?? '', url: s.url }) : t(`models.${state}.how`)}</p>
      ${btn(t('models.again'), () => void refresh(), { kind: 'tonal', icon: 'refresh' })}</section>
    ${s.running ? html`<section class="card"><h2>${t('models.here')}</h2>
      ${s.models.length ? html`${searchBox(t('models.pick'), search, draw)}<ul class="model-list">${s.models.filter((x) => m.test(x.name)).map((x) => html`<li>
          <span class="model-name" data-user-text><strong>${x.name}</strong> <small>${x.params}</small></span><span>${size(x.size)}</span>${fit(x)}
          <span class="row">${iconBtn('chat', tf('models.chat', { name: x.name }), () => { chatModel = x.name; turns = []; go('tools', 'models', 'chat'); })}${iconBtn('delete', tf('models.remove', { name: x.name }), () => void remove(x.name))}</span></li>`)}</ul>`
        : empty(t('models.none'), 'download', btn(t('models.tab.get'), () => go('tools', 'models', 'get'), { kind: 'tonal' }))}</section>
    <section class="card"><h2>${t('models.loaded')}</h2>${s.loaded.length ? html`<ul class="plain-list">${s.loaded.map((x) => html`<li><span data-user-text>${x.name}</span><span>${size(x.size)}</span>${btn(t('models.free'), () => void ask({ op: 'ollama-unload', name: x.name }).then(refresh), { kind: 'text' })}</li>`)}</ul>` : html`<p class="muted">${t('models.loaded.none')}</p>`}</section>` : nothing}
    <section class="card"><h2>${t('models.computer')}</h2><p>${tf('models.memory', { free: size(s.computer.free), total: size(s.computer.memory), threads: s.computer.threads })}</p></section>`;
}

let wanted = '';
function get(s: Status): TemplateResult {
  const start = async () => {
    if (!wanted.trim()) return;
    if (await ask({ op: 'ollama-pull', name: wanted.trim() })) { record('models', `download ${wanted.trim()}`); wanted = ''; await watchDownloads(); }
  };
  return html`<section class="card">
      <form class="api-add" @submit=${(e: Event) => { e.preventDefault(); void start(); }}>
        ${textField(t('models.get.name'), wanted, (v) => { wanted = v; }, { supporting: t('models.get.hint') })}
        ${btn(t('models.get.start'), () => void start(), { icon: 'download', disabled: !s.running, why: t(s.installed ? 'models.stopped' : 'models.missing') })}</form>
      <p><a href="https://ollama.com/library" target="_blank" rel="noreferrer">${t('models.get.library')}</a></p></section>
    <section class="card"><h2>${t('models.downloads')}</h2>
      ${downloads.length ? html`<ul class="download-list">${downloads.map((d) => html`<li>
          <span data-user-text><strong>${d.name}</strong></span><span class="status-pill ${d.state === 'done' ? 'ok' : d.state === 'failed' ? 'bad' : ''}">${t(`models.state.${d.state}`)}</span>
          ${d.state === 'running' ? btn(t('models.stop'), () => void ask({ op: 'ollama-cancel', name: d.name }).then(watchDownloads), { kind: 'text', icon: 'stop' }) : iconBtn('close', t('models.dismiss'), () => void ask({ op: 'ollama-clear', name: d.name }).then(watchDownloads))}
          ${d.state === 'running' ? html`<progress max=${d.total || 1} value=${d.total ? d.done : nothing} aria-label=${d.name}></progress><small>${d.total ? `${size(d.done)} / ${size(d.total)}` : d.step}</small>${curious(() => ({ job: 'Downloading a model', state: 'running', done: d.total ? d.done : undefined, total: d.total || undefined, unit: 'bytes', stages: [] }))}` : d.error ? html`<small role="alert">${d.error}</small>` : nothing}</li>`)}</ul>`
        : html`<p class="muted">${t('models.downloads.none')}</p>`}</section>`;
}

let chatModel = '';
let turns: Turn[] = [];
let message = '';
let writing: number | null = null;
let conversation = 0;

/** The newest turns that still fit the largest request a host reads (128 KB). */
export function recent<T>(all: T[], limit = 100_000): T[] {
  let from = all.length - 1;
  for (let size = 0; from >= 0; from--) {
    size += new TextEncoder().encode(JSON.stringify(all[from])).length;
    if (size > limit) break;
  }
  return all.slice(Math.min(from + 1, all.length - 1));
}

async function say_(): Promise<void> {
  const text = message.trim();
  if (!text || writing !== null) return;
  const mine = conversation;
  turns.push({ role: 'user', content: text });
  message = '';
  const reply: Turn = { role: 'assistant', content: '' };
  const history = recent(turns.map((x) => ({ role: x.role, content: x.content })));
  turns.push(reply);
  writing = 0; draw();
  const started = await ask<{ id: number }>({ op: 'ollama-chat', model: chatModel, messages: history });
  if (started && mine === conversation) {
    writing = started.id;
    for (;;) {
      const c = await ask<{ text: string; done: boolean; error: string; tokens: number; ms: number }>({ op: 'ollama-chat-poll', id: started.id });
      if (!c || mine !== conversation) break;
      Object.assign(reply, { content: c.text, error: c.error, tokens: c.tokens, ms: c.ms });
      draw();
      if (c.done) break;
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  // A new chat that began while this answer was starting leaves nothing running on the host.
  else if (started) void ask({ op: 'ollama-chat-stop', id: started.id });
  if (mine === conversation) { writing = null; draw(); }
}
function stopChat(): void {
  if (writing) void ask({ op: 'ollama-chat-stop', id: writing });
}

function chat(s: Status): TemplateResult {
  if (!s.running || !s.models.length) return html`<section class="card">${empty(t(s.running ? 'models.none' : s.installed ? 'models.stopped' : 'models.missing'), 'chat', btn(t('models.tab.runtime'), () => go('tools', 'models'), { kind: 'tonal' }))}</section>`;
  if (!s.models.some((m) => m.name === chatModel)) chatModel = s.models[0].name;
  return html`<section class="card chat">
    <div class="api-add">${select(t('models.pick'), chatModel, s.models.map((m) => [m.name, m.name]), (v) => { chatModel = v; draw(); })}
      ${btn(t('models.newChat'), () => { stopChat(); conversation++; writing = null; turns = []; draw(); }, { kind: 'text', icon: 'add_comment' })}</div>
    <ol class="chat-log" aria-live="polite">${turns.map((x) => html`<li class=${x.role}><strong data-user-text>${x.role === 'user' ? t('models.you') : chatModel}</strong><p data-user-text>${x.content || (writing !== null ? t('models.writing') : '')}</p>${x.error ? html`<small role="alert">${x.error}</small>` : x.tokens && x.ms ? html`<small>${tf('models.speed', { tokens: x.tokens, seconds: (x.ms / 1000).toFixed(1) })}</small>` : nothing}</li>`)}</ol>
    ${turns.length ? nothing : html`<p class="muted">${t('models.chat.none')}</p>`}
    <form class="api-add" @submit=${(e: Event) => { e.preventDefault(); void say_(); }}>
      <input class="api-address" aria-label=${t('models.message')} placeholder=${t('models.message')} .value=${live(message)} @input=${(e: Event) => { message = (e.target as HTMLInputElement).value; }}>
      ${writing !== null ? btn(t('models.stop'), stopChat, { kind: 'outlined', icon: 'stop' }) : btn(t('models.ask'), () => void say_(), { important: true, icon: 'send' })}</form></section>`;
}

export function view(params: string[], redraw: () => void): TemplateResult {
  draw = redraw;
  const section = SECTIONS.find((s) => s[0] === params[0])?.[0] ?? 'runtime';
  const head = html`${pageHeader(t('models.title'), t('models.subtitle'))}
    <nav class="sub-tabs" aria-label=${t('models.sections')}>${SECTIONS.map(([id, ic]) => html`<a href="#/tools/models/${id}" class=${section === id ? 'active' : ''} aria-current=${section === id ? 'page' : 'false'}>${icon(ic)}${t(`models.tab.${id}`)}</a>`)}</nav>`;
  if (!hasHost() && !status) {
    // Demo data still draws the page; a browser with no host says what is needed.
    if (!asked) void refresh().then(() => void watchDownloads());
    return html`${head}<section class="card">${empty(failed || t('api.needHost'), 'lan', btn(t('nav.hosts'), () => go('connect'), { kind: 'tonal' }))}</section>`;
  }
  if (!asked) void refresh().then(() => void watchDownloads());
  if (!status) return html`${head}<section class="card">${failed ? html`<p role="alert">${failed}</p>${btn(t('models.again'), () => void refresh(), { kind: 'tonal' })}` : html`<p aria-busy="true">${t('loading')}…</p>`}</section>`;
  return html`${head}${section === 'runtime' ? runtime(status) : section === 'get' ? get(status) : chat(status)}`;
}
