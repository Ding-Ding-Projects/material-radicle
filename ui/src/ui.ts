// Shared feedback: snackbars, dialogs, sounds, narration, clipboard and context menus.
import { zh } from './cantonese';
import { growFrom, opener, shrinkTo } from './motion/grow';
import { timing } from './motion/play';
import { render, nothing, TemplateResult } from 'lit';
import { newSearch, searchBox, filterBy } from './regex/search-box';
import { settings } from './settings';
import { plain } from './c';
import { history } from './history';
import { t, tf } from './i18n';
import { openModal } from './modal';
import { say } from './personal/narrator';
import { html, say as worded } from './words';

let toastHost: HTMLElement | null = null;

export function toast(message: string, o: { action?: string; onAction?: () => void; timeout?: number; tone?: 'error' | 'info'; extra?: TemplateResult } = {}): void {
  message = zh(message);
  o = { ...o, action: zh(o.action) };
  if (!toastHost) {
    toastHost = document.createElement('div');
    toastHost.className = 'toast-host';
    toastHost.setAttribute('role', 'status');
    toastHost.setAttribute('aria-live', 'polite');
    document.body.append(toastHost);
  }
  const el = document.createElement('div');
  el.className = `toast ${o.tone ?? 'info'}`;
  render(html`<span>${message}</span>${o.action ? html`<button class="toast-action" @click=${() => { o.onAction?.(); el.remove(); }}>${o.action}</button>` : nothing}<button class="toast-close" aria-label=${t('action.dismiss')} @click=${() => el.remove()}>×</button>${o.extra ? html`<div class="toast-extra">${o.extra}</div>` : nothing}`, el);
  toastHost.append(el);
  setTimeout(() => el.remove(), o.timeout ?? 5000);
  narrate(message, 'info');
}

const EMOJI: Record<string, string> = { confirm: '🤔', danger: '⚠️', info: '💡', success: '🎉', error: '🙈', help: '🧭' };

export function dialog(title: string, body: TemplateResult | string, actions: { label: string; value: string; primary?: boolean }[], kind: keyof typeof EMOJI = 'info'): Promise<string> {
  title = zh(title);
  body = zh(body);
  actions = actions.map((a) => ({ ...a, label: zh(a.label) }));
  return new Promise((resolve) => {
    const from = opener();
    const host = document.createElement('div');
    document.body.append(host);
    const emoji = settings.effective().dialogEmoji && !settings.effective().schoolMode ? html`<span class="dialog-emoji" aria-hidden="true">${EMOJI[kind]}</span>` : nothing;
    const close = (v: string) => { resolve(v); if (plain()) shrinkTo(host.querySelector('dialog'), 'dialogs', from); host.remove(); };
    if (plain()) {
      render(html`<dialog open class="plain-dialog" @cancel=${() => close('cancel')}><h2>${emoji}${title}</h2><div>${body}</div><div class="actions">${actions.map((a) => html`<button class="plain-btn" @click=${() => close(a.value)}>${a.label}</button>`)}</div></dialog>`, host);
      (host.querySelector('dialog') as HTMLDialogElement)?.focus();
      return;
    }
    render(html`<md-dialog open @closed=${(e: Event) => close((e.target as any).returnValue || 'cancel')}>
      <div slot="headline">${emoji}${title}</div>
      <form slot="content" id="dlg-form" method="dialog">${body}</form>
      <div slot="actions">${actions.map((a) => a.primary
        ? html`<md-filled-button class=${kind === 'info' ? 'shine' : ''} form="dlg-form" value=${a.value}>${a.label}</md-filled-button>`
        : html`<md-text-button form="dlg-form" value=${a.value}>${a.label}</md-text-button>`)}</div>
    </md-dialog>`, host);
    growDialog(host.querySelector('md-dialog'), from);
  });
}

/** md-dialog runs its own script animation, so it is told what to play. */
function growDialog(el: any, from: DOMRect | null): void {
  if (!el) return;
  const t = timing('dialogs');
  // Without motion md-dialog must not animate either.
  if (!t) { el.quick = true; return; }
  const dx = from ? from.left + from.width / 2 - innerWidth / 2 : 0;
  const dy = from ? from.top + from.height / 2 - innerHeight / 2 : 24;
  const away = `translate(${dx}px, ${dy}px) scale(.3)`;
  const o = { duration: t.duration, easing: t.easing };
  const fade = { duration: t.duration * 0.7, easing: 'linear' };
  el.getOpenAnimation = () => ({ dialog: [[[{ transform: away }, { transform: 'none' }], o]], scrim: [[[{ opacity: 0 }, { opacity: 0.32 }], fade]], container: [[[{ opacity: 0 }, { opacity: 1 }], fade]] });
  el.getCloseAnimation = () => ({ dialog: [[[{ transform: 'none' }, { transform: away }], o]], scrim: [[[{ opacity: 0.32 }, { opacity: 0 }], fade]], container: [[[{ opacity: 1 }, { opacity: 0 }], o]], headline: [[[{ opacity: 1 }, { opacity: 0 }], fade]], content: [[[{ opacity: 1 }, { opacity: 0 }], fade]], actions: [[[{ opacity: 1 }, { opacity: 0 }], fade]] });
}

export async function confirm(title: string, body: string, yes = t('action.continue')): Promise<boolean> {
  return (await dialog(title, body, [{ label: t('action.cancel'), value: 'cancel' }, { label: yes, value: 'ok', primary: true }], 'confirm')) === 'ok';
}

/** Asks for a piece of text in a dialog; resolves to the text, or null if the person cancels. */
export async function promptText(title: string, initial = ''): Promise<string | null> {
  let value = initial;
  const body = html`<label class="plain-field prompt-field"><span>${title}</span><textarea rows="6" .value=${initial} @input=${(e: Event) => { value = (e.target as HTMLTextAreaElement).value; }}></textarea></label>`;
  return (await dialog(title, body, [{ label: t('action.cancel'), value: 'cancel' }, { label: t('action.save'), value: 'ok', primary: true }], 'info')) === 'ok' ? value.trim() : null;
}

/**
 * Two-key confirmation for destructive actions. Two keys that work apart from each other, typing the
 * exact name and turning a switch, free a slider, and only the slider moved all the way does it.
 * A press at the far end of the track is no slide, and letting go halfway puts it back.
 */
export function superConfirm(what: string, name: string, action: string): Promise<boolean> {
  return new Promise((resolve) => {
    let typed = '';
    let turned = false;
    let at = 0;
    let pressed: 'no' | 'first' | 'drag' | 'jumped' = 'no';
    let result = false;
    const title = `${action} ${what}?`;
    const free = () => typed === name && turned;
    const letGo = () => { pressed = 'no'; if (!result && at) { at = 0; modal.redraw(); } };
    const slide = (e: Event) => {
      const range = e.target as HTMLInputElement;
      const to = Number(range.value);
      if (result) return;
      if (pressed === 'first') pressed = to - at > 40 ? 'jumped' : 'drag';
      at = !free() || pressed === 'jumped' ? 0 : to;
      if (at !== to) range.value = String(at);
      if (at === 100) { result = true; sound('success'); setTimeout(() => modal.close(), 260); }
      modal.redraw();
    };
    const turn = () => { turned = !turned; if (!free()) at = 0; modal.redraw(); };
    const key = (n: number, done: boolean, label: string, control: TemplateResult) => html`<div class="sc-key" data-on=${done}><span class="sc-mark" aria-hidden="true">${done ? '✓' : n}</span><div><span id="sc-key-${n}">${label}</span>${control}</div></div>`;
    const modal = openModal(() => html`
        <h2>${settings.effective().dialogEmoji ? '⚠️ ' : ''}${title}</h2>
        <p>${t('confirm.lost')} <strong>${name}</strong></p>
        ${key(1, typed === name, t('confirm.key1'), html`<input autocomplete="off" spellcheck="false" autofocus data-no-draft aria-labelledby="sc-key-1" .value=${typed} @input=${(e: Event) => { typed = (e.target as HTMLInputElement).value; if (!free()) at = 0; modal.redraw(); }}>`)}
        ${key(2, turned, t('confirm.key2'), plain() ? html`<input type="checkbox" aria-labelledby="sc-key-2" .checked=${turned} @change=${turn}>` : html`<button type="button" class="sc-turn" role="switch" aria-checked=${turned} aria-labelledby="sc-key-2" @click=${turn}><span></span></button>`)}
        <div class="sc-slide" data-free=${free()} data-done=${result} style="--at:${at / 100}">
          <span aria-hidden="true">${result ? t('confirm.done') : tf('confirm.slide', { action: action.toLowerCase() })}</span>
          <input type="range" min="0" max="100" step="1" .value=${String(at)} ?disabled=${!free()} aria-label=${tf('confirm.slide', { action: action.toLowerCase() })} aria-valuetext="${at}%"
            @pointerdown=${() => { pressed = 'first'; }} @pointerup=${letGo} @pointercancel=${letGo} @input=${slide}>
        </div>
        ${free() ? nothing : html`<p class="why">${t('confirm.why')}</p>`}
        <div class="actions row"><button type="button" class="plain-btn sc-exit" @click=${() => modal.close()}>${t('confirm.exit')}</button></div>`, { label: title, className: 'super-confirm', alert: true, onClose: () => resolve(result) });
  });
}

export async function copy(text: string, what = 'Text'): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    sound('success');
    toast(`${what} copied`);
  } catch {
    toast(`${t('copy.failed')} ${text}`, { tone: 'error', timeout: 10000 });
  }
}

// Short synthesised cues. Each one is a gentle two-note chime, never a buzzer.
let audio: AudioContext | null = null;
const CUES: Record<string, [number, number][]> = {
  success: [[660, 0], [880, 0.08]], open: [[520, 0]], error: [[330, 0], [262, 0.1]], tada: [[523, 0], [659, 0.08], [784, 0.16], [1047, 0.24]], invalid: [[300, 0], [300, 0.12]], toggle: [[720, 0]],
};
export function sound(name: keyof typeof CUES): void {
  const s = settings.effective();
  if (!s.sounds || s.adhd.lowStimulation) return;
  try {
    audio ??= new AudioContext();
    const t0 = audio.currentTime;
    for (const [freq, at] of CUES[name]) {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(0.08, t0 + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.25);
      o.connect(g).connect(audio.destination);
      o.start(t0 + at);
      o.stop(t0 + at + 0.3);
    }
  } catch {
    /* no audio device: visible feedback is already complete */
  }
}

// Narration: one utterance at a time, rate-limited per category, off unless the person turns it on.
export function voices(): SpeechSynthesisVoice[] {
  return typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices();
}
export function pickVoice(lang: 'en' | 'yue'): SpeechSynthesisVoice | undefined {
  const s = settings.effective();
  const want = lang === 'en' ? s.narrationVoiceEn : s.narrationVoiceYue;
  const list = voices();
  if (want) { const v = list.find((x) => x.voiceURI === want); if (v) return v; }
  return lang === 'en' ? list.find((v) => v.lang.startsWith('en')) : list.find((v) => /^(yue|zh-HK)/i.test(v.lang));
}
export function narrate(text: string, category = 'info'): void {
  say(text, category);
}

// Context menus: every element can be right-clicked. Items show their keyboard shortcut.
export interface MenuItem { label: string; shortcut?: string; run: () => void; disabled?: string }
let menuHost: HTMLElement | null = null;
export function contextMenu(x: number, y: number, items: MenuItem[]): void {
  items = items.map((i) => ('label' in i ? { ...i, label: zh(i.label) } : i));
  menuHost?.remove();
  const before = document.activeElement as HTMLElement | null;
  const host = (menuHost = document.createElement('div'));
  host.className = 'context-menu';
  const state = newSearch();
  // The menu grows from what opened it and goes back there.
  const from = opener() ?? new DOMRect(x, y, 1, 1);
  let off: ((e: Event) => void) | null = null;
  const close = (restore = true) => {
    if (host.isConnected) shrinkTo(host, 'menus', from);
    host.remove();
    if (off) document.removeEventListener('pointerdown', off, true);
    if (restore && before?.isConnected) before.focus();
  };
  const draw = () => {
    const found = filterBy(state, items, (i) => i.label, draw);
    render(html`${searchBox({ label: t('menu.filter'), state, onChange: draw })}
      <p class="sr-only" role="status">${tf('menu.count', { count: found.items.length })}</p>
      <div role="menu">${found.items.map((i) => html`<button role="menuitem" ?disabled=${!!i.disabled} title=${i.disabled ?? nothing} aria-keyshortcuts=${i.shortcut ? i.shortcut.replace('Ctrl', 'Control') : nothing} @click=${() => { close(); i.run(); }}><span>${i.label}</span>${i.shortcut ? html`<kbd>${i.shortcut}</kbd>` : nothing}</button>`)}</div>
      ${found.items.length || found.pending ? nothing : html`<p class="help">${t('menu.noMatch')}</p>`}`, host);
  };
  draw();
  document.body.append(host);
  const box = host.getBoundingClientRect();
  host.style.left = `${Math.max(8, Math.min(x, innerWidth - box.width - 8))}px`;
  host.style.top = `${Math.max(8, Math.min(y, innerHeight - box.height - 8))}px`;
  // Wrapped labels and the filter box can make a menu taller than the window.
  Object.assign(host.style, { maxHeight: 'calc(100vh - 16px)', overflowY: 'auto' });
  growFrom(host, 'menus', from);
  (host.querySelector('input, md-outlined-text-field') as HTMLElement | null)?.focus();
  off = (e: Event) => { if (!host.contains(e.target as Node)) close(false); };
  document.addEventListener('pointerdown', off, true);
  host.addEventListener('keydown', (e) => {
    const btns = [...host.querySelectorAll('[role="menuitem"]:not([disabled])')] as HTMLElement[];
    const i = btns.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') { e.preventDefault(); if (state.text) { state.text = ''; draw(); } else close(); }
    if (e.key === 'ArrowDown') { btns[(i + 1) % btns.length]?.focus(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { btns[i <= 0 ? btns.length - 1 : i - 1]?.focus(); e.preventDefault(); }
  });
}

/**
 * The one way to show a time. Uses the chosen zone (America/Toronto unless changed) and a 24-hour
 * clock unless the person picks 12-hour. Takes milliseconds.
 */
export function formatTime(ms: number, o: { date?: boolean; seconds?: boolean; zone?: boolean } = {}): string {
  const s = settings.effective();
  const { date = true, seconds = false, zone = true } = o;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: s.timeZone === 'device' ? undefined : s.timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: s.clock === '12' ? 'h12' : 'h23',
    timeZoneName: 'short',
  }).formatToParts(new Date(ms));
  const p = (type: Intl.DateTimeFormatPartTypes) => parts.find((x) => x.type === type)?.value ?? '';
  const half = s.clock === '12' ? (/^p/i.test(p('dayPeriod')) ? ' PM' : ' AM') : '';
  const time = `${p('hour')}:${p('minute')}${seconds ? ':' + p('second') : ''}${half}`;
  return [date ? `${p('year')}-${p('month')}-${p('day')}` : '', time, zone ? p('timeZoneName') : ''].filter(Boolean).join(' ');
}

export function relTime(seconds: number): string {
  if (!seconds) return '';
  const d = Date.now() / 1000 - seconds;
  if (d < 60) return 'just now';
  if (d < 3600) return worded`${Math.floor(d / 60)} min ago`;
  if (d < 86400) return worded`${Math.floor(d / 3600)} h ago`;
  if (d < 86400 * 30) return worded`${Math.floor(d / 86400)} days ago`;
  return formatTime(seconds * 1000);
}

export function record(kind: string, detail: string): void {
  if (kind === 'setting' && history.justTracked()) return;
  history.add(kind, detail);
}
