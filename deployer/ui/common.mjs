// State and the small pieces every screen uses.
import { html, nothing } from 'lit';
import { STRINGS } from './strings.mjs';
import { visible } from './form.mjs';

export const api = window.deployer;

export const state = {
  settings: { language: 'en', theme: 'system', motion: 'system', moments: 'window', sound: true, dimSum: true, look: 'modern', downloads: '', reach: 'lan', imageSource: 'published', openOwner: true },
  info: {}, targets: null, picked: null, wizard: null, jobs: new Map(), instances: [], health: {}, moment: null, ask: null, sheet: null, find: null, stop: null, removal: null, logs: {}, menu: null,
  search: '', regex: false, clean: false, toast: '', announce: '', verify: null, online: navigator.onLine,
};

// The page hands its redraw and navigation here, so the screens need not import the page.
export const app = { draw: () => {}, go: (path) => { location.hash = `#/${path}`; } };
export const draw = () => app.draw();
export const go = (path) => app.go(path);

// Bilingual shows English then Hong Kong Chinese; identical words are shown once.
const both = (en, zh) => (!zh || en === zh ? en : `${en} · ${zh}`);
export const tr = (key, ...args) => {
  const words = STRINGS[key];
  if (!words) return key;
  // A translated argument ({ en, 'zh-HK' }) is filled in per language, so bilingual text never nests.
  const fill = (text, lang) => args.reduce((out, arg, i) => out.replaceAll(`{${i}}`, String((arg && typeof arg === 'object' ? arg[lang] ?? arg.en : arg) ?? '')), text);
  const [en, zh] = [fill(words[0], 'en'), fill(words[1], 'zh-HK')];
  return state.settings.language === 'both' ? both(en, zh) : state.settings.language === 'zh-HK' ? zh : en;
};
export const tx = (value) => {
  if (!value || typeof value !== 'object') return String(value ?? '');
  if (state.settings.language === 'both') return both(value.en ?? '', value['zh-HK']);
  return value[state.settings.language] ?? value.en ?? '';
};

// en-CA writes YYYY-MM-DD and a 24-hour clock, which is used in every language.
export const locale = () => 'en-CA';
export const clock = (value, seconds = true) => new Date(value).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}), hour12: false });
export const stamp = (value) => new Date(value).toLocaleString(locale(), { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, timeZoneName: 'short' });

export const icon = (name, size = 20) => html`<span class="ms" aria-hidden="true" style="font-size:${size}px">${name}</span>`;
export const badge = (text, tone = 'plain', name) => html`<span class="badge ${tone}">${name ? icon(name, 15) : nothing}${text}</span>`;

/** Why a control is off, in the chosen language. `off` is false, or [English, Cantonese]. */
export const whyOff = (off) => (off ? tx(Array.isArray(off) ? { en: off[0], 'zh-HK': off[1] } : { en: 'This is off until the step before it is done.', 'zh-HK': '要做咗上一步先用得。' }) : nothing);

/**
 * A button. kind: filled, tonal, outlined, text or danger. One that is off stays reachable with the
 * keyboard and says why (ui/src/personal/explainer.ts draws the card), so it is never a dead end.
 */
export const button = (label, { kind = 'tonal', icon: name, on, off = false, aria, id } = {}) =>
  html`<button type="button" class="btn ${kind}" id=${id ?? nothing} aria-disabled=${off ? 'true' : nothing} data-why=${whyOff(off)} aria-label=${aria ?? nothing} @click=${off ? nothing : on}>${name ? icon(name, 18) : nothing}<span>${label}</span></button>`;

export const radio = ({ name, title, detail, checked, pick, off = false, extra }) => html`<label class="opt ${checked ? 'on' : ''} ${off ? 'off' : ''}" tabindex=${off ? '0' : nothing} aria-disabled=${off ? 'true' : nothing} data-why=${whyOff(off)}>
  <input type="radio" name=${name} .checked=${checked} ?disabled=${!!off} @change=${pick}>
  <span class="opt-text"><span class="opt-title">${title}${extra ?? nothing}</span>${detail ? html`<span class="muted">${detail}</span>` : nothing}</span></label>`;

/**
 * For what cannot be undone: the second key after a typed name. It acts only when it is held for two
 * seconds, with the pointer, Enter or Space; letting go before that does nothing.
 */
let holding;
const letGo = (e) => { clearTimeout(holding); holding = undefined; e.currentTarget.classList.remove('holding'); };
const press = (on) => (e) => {
  if (holding || (e.type === 'keydown' && !['Enter', ' '].includes(e.key))) return;
  if (e.type === 'keydown') e.preventDefault();
  const el = e.currentTarget;
  el.classList.add('holding');
  holding = setTimeout(() => { holding = undefined; el.classList.remove('holding'); on(); }, 2000);
};
export const holdButton = (label, { icon: name, on, off = false } = {}) => html`<button type="button" class="btn danger hold" aria-disabled=${off ? 'true' : nothing} data-why=${whyOff(off)} aria-describedby="hold-help"
    @pointerdown=${off ? nothing : press(on)} @pointerup=${letGo} @pointerleave=${letGo} @pointercancel=${letGo} @keydown=${off ? nothing : press(on)} @keyup=${letGo} @blur=${letGo}>${name ? icon(name, 18) : nothing}<span>${label}</span></button>
  <span class="sr" id="hold-help">${tr('holdHelp')}</span>`;

/** The target beside a path box: one dropped file or folder of the right kind fills the box, anything else says why not. */
const drops = new Map();
export function dropBox(id, kind, onPath) {
  const now = drops.get(id) ?? {};
  const say = (is, words) => { drops.set(id, { is, words }); draw(); };
  const drop = async (e) => {
    e.preventDefault();
    const files = [...(e.dataTransfer?.files ?? [])];
    if (files.length !== 1) return say('bad', tr(files.length ? 'dropOne' : 'dropNoFile'));
    const path = api.pathOf(files[0]);
    const found = path ? await api.pathInfo(path) : { exists: false };
    if (!found.exists) return say('bad', tr('dropGone'));
    if (found.directory !== (kind === 'folder')) return say('bad', tr(kind === 'folder' ? 'dropNeedFolder' : 'dropNeedFile', found.name));
    onPath(path);
    say('ok', tr('dropDone', found.name));
  };
  return html`<div class="drop ${now.is ?? ''}" @dragover=${(e) => { e.preventDefault(); if (now.is !== 'over') say('over', tr('dropLetGo')); }} @dragleave=${() => say()} @drop=${drop}>
    ${icon(now.is === 'ok' ? 'check_circle' : now.is === 'bad' ? 'block' : 'place_item', 18)}<span role="status">${now.words ?? tr(kind === 'folder' ? 'dropFolder' : 'dropFile')}</span></div>`;
}

export const toggle = (title, detail, on, flip) => html`<button type="button" role="switch" class="switch" aria-checked=${on ? 'true' : 'false'} @click=${() => flip(!on)}>
  <span class="grow"><strong>${title}</strong>${detail ? html`<span class="muted block">${detail}</span>` : nothing}</span><span class="sw" aria-hidden="true"></span></button>`;

const selectWords = () => ({
  search: tr('selSearch'), choose: tr('selChoose'), regex: tr('selRegex'), bad: tr('selBad'), nothing: tr('selNothing'),
  choices: (n) => tr('selChoices', n), match: (n, total) => tr('selMatch', n, total),
});

/** The one dropdown used everywhere (ui/src/select-box.ts). */
export const select = (label, options, value, change) => html`<mr-select block label=${label} ?plain=${state.settings.look === 'plain'}
  .words=${selectWords()} .options=${options.map(([v, text]) => ({ value: String(v), label: text }))} .value=${String(value)}
  @change=${(e) => e.target.value !== String(value) && change(e.target.value)}></mr-select>`;

// Text with web addresses in it (price pages, for example) gets real links, opened outside the app.
export const linked = (value) => value.split(/(https:\/\/\S*[^\s).,。）])/).map((part, i) => (i % 2 ? html`<a href=${part} @click=${(e) => { e.preventDefault(); open(part); }}>${part}</a>` : part));

export const facts = (pairs) => html`<dl class="facts">${pairs.filter(Boolean).map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>`;

export const head = (title, sub, actions) => html`<div class="head pad"><div class="grow"><h1 tabindex="-1">${title}</h1>${sub ? html`<p class="muted">${sub}</p>` : nothing}</div>${actions ? html`<div class="row">${actions}</div>` : nothing}</div>`;

const STAGES = ['target', 'options', 'review', 'deploy'];
export const stepBar = (at) => html`<ol class="stepbar pad" aria-label=${tr('stepsLabel')}>${STAGES.map((s, i) => html`<li class=${i === at ? 'now' : i < at ? 'past' : ''} aria-current=${i === at ? 'step' : 'false'}>
  ${i ? html`<span class="dash" aria-hidden="true"></span>` : nothing}${i < at ? icon('check_circle', 16) : nothing}${tr(`stage_${s}`)}</li>`)}</ol>`;

/** The page frame: header, scrolling body, optional side column and footer. */
export const screen = ({ top, body, side, foot }) => html`<div class="work"><div class="lead">${top ?? nothing}<div class="scroll pad">${body}</div></div>${side && side !== nothing ? html`<aside class="side">${side}</aside>` : nothing}</div>${foot ? html`<footer class="foot pad">${foot}</footer>` : nothing}`;
export const spacer = () => html`<span class="grow"></span>`;

const STATE_WORD = { active: 'st_active', done: 'st_done', fail: 'st_fail', todo: 'st_todo' };
const STATE_ICON = { done: 'check', fail: 'close' };

/** The route: what the deployment is made of, top to bottom, ending at the address you open. */
export function routeList(stops, title, after) {
  return html`<section class="route"><h2>${title}</h2><ol>${stops.map((stop, i) => {
    const s = stop.state ?? (stop.pending ? 'todo' : 'set');
    const value = stop.pending && s === 'done' && stop.link ? stop.link : tx(stop.value);
    return html`<li class=${s}><span class="rail"><span class="dot">${s === 'active' ? icon('progress_activity', 18) : icon(STATE_ICON[s] ?? stop.icon, 18)}</span>${i < stops.length - 1 ? html`<span class="wire" aria-hidden="true"></span>` : nothing}</span>
      <span class="stop"><span class="muted">${tx(stop.label)}${STATE_WORD[s] && stop.state ? `, ${tr(STATE_WORD[s]).toLowerCase()}` : ''}</span><strong>${value}</strong>${stop.detail ? html`<span class="muted">${tx(stop.detail)}</span>` : nothing}</span></li>`;
  })}</ol>${after ?? nothing}</section>`;
}

export const errorText = (error) => String(error?.message ?? error).replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, '');

let toastTimer;
/** Set by shared.mjs: reads a message aloud when the narrator is on. */
export const heard = { say: () => {} };

export function toast(message) {
  state.toast = message;
  if (message) heard.say(message);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { state.toast = ''; draw(); }, 6000);
  draw();
}
export const safely = async (work) => { try { return await work(); } catch (error) { toast(errorText(error)); } };

export const copy = (value) => safely(async () => { await api.copy(value); toast(tr('copied')); });
export const open = (url) => safely(() => api.open(url));
export const focusHeading = () => requestAnimationFrame(() => document.querySelector('main h1')?.focus());
export const nameOf = (id) => state.targets?.find((t) => t.id === id)?.title ?? id;
export const titleOf = (id) => tx(nameOf(id));
export const busy = (id) => [...state.jobs.values()].some((j) => j.instanceId === id && !j.end);
export { visible };
