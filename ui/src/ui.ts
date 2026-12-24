// Shared feedback: snackbars, dialogs, sounds, narration, clipboard and context menus.
import { growFrom, opener, shrinkTo } from './motion/grow';
import { timing } from './motion/play';
import { render, nothing, TemplateResult } from 'lit';
import { settings } from './settings';
import { plain } from './c';
import { history } from './history';
import { t, tf } from './i18n';
import { openModal } from './modal';
import { html } from './words';

let toastHost: HTMLElement | null = null;

export function toast(message: string, o: { action?: string; onAction?: () => void; timeout?: number; tone?: 'error' | 'info' } = {}): void {
  if (!toastHost) {
    toastHost = document.createElement('div');
    toastHost.className = 'toast-host';
    toastHost.setAttribute('role', 'status');
    toastHost.setAttribute('aria-live', 'polite');
    document.body.append(toastHost);
  }
  const el = document.createElement('div');
  el.className = `toast ${o.tone ?? 'info'}`;
  render(html`<span>${message}</span>${o.action ? html`<button class="toast-action" @click=${() => { o.onAction?.(); el.remove(); }}>${o.action}</button>` : nothing}<button class="toast-close" aria-label=${t('action.dismiss')} @click=${() => el.remove()}>×</button>`, el);
  toastHost.append(el);
  setTimeout(() => el.remove(), o.timeout ?? 5000);
  narrate(message, 'info');
}

const EMOJI: Record<string, string> = { confirm: '🤔', danger: '⚠️', info: '💡', success: '🎉', error: '🙈', help: '🧭' };

export function dialog(title: string, body: TemplateResult | string, actions: { label: string; value: string; primary?: boolean }[], kind: keyof typeof EMOJI = 'info'): Promise<string> {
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
 * Two-key confirmation for destructive actions: the person types the exact name of the thing,
 * then holds the button. Either step alone does nothing.
 */
export function superConfirm(what: string, name: string, action: string): Promise<boolean> {
  return new Promise((resolve) => {
    let typed = '';
    let result = false;
    let timer: number | undefined;
    const title = `${action} ${what}?`;
    const arm = (e: Event) => { (e.currentTarget as HTMLElement).classList.add('holding'); timer = window.setTimeout(() => { result = true; modal.close(); }, 2000); };
    const release = (e: Event) => { (e.currentTarget as HTMLElement).classList.remove('holding'); clearTimeout(timer); };
    const modal = openModal(() => html`
        <h2>${settings.effective().dialogEmoji ? '⚠️ ' : ''}${title}</h2>
        <p>${t('confirm.lost')} <strong>${name}</strong></p>
        <label class="plain-field"><span>${t('confirm.name')}</span><input autocomplete="off" autofocus data-no-draft .value=${typed} @input=${(e: Event) => { typed = (e.target as HTMLInputElement).value; modal.redraw(); }}></label>
        <div class="actions row">
          <button class="plain-btn" @click=${() => modal.close()}>${t('action.cancel')}</button>
          <button class="hold-btn" ?disabled=${typed !== name}
            @pointerdown=${arm} @pointerup=${release} @pointerleave=${release} @pointercancel=${release}
            @keydown=${(e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && typed === name) arm(e); }}
            @keyup=${release}>${tf('confirm.hold', { action: action.toLowerCase() })}</button>
          ${typed !== name ? html`<span class="why">${t('confirm.why')}</span>` : nothing}
        </div>`, { label: title, className: 'super-confirm', alert: true, onClose: () => { clearTimeout(timer); resolve(result); } });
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
const lastSpoken = new Map<string, number>();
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
  const s = settings.effective();
  if (!s.narration || typeof speechSynthesis === 'undefined') return;
  const now = Date.now();
  if (category !== 'error' && now - (lastSpoken.get(category) ?? 0) < 4000) return;
  lastSpoken.set(category, now);
  speechSynthesis.cancel();
  const langs: ('en' | 'yue')[] = s.language === 'both' ? ['en', 'yue'] : s.language === 'yue' ? ['yue'] : ['en'];
  for (const l of langs) {
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(l);
    if (v) u.voice = v;
    u.lang = l === 'yue' ? 'zh-HK' : 'en';
    u.rate = s.narrationRate;
    u.pitch = s.narrationPitch;
    speechSynthesis.speak(u);
  }
}

// Context menus: every element can be right-clicked. Items show their keyboard shortcut.
export interface MenuItem { label: string; shortcut?: string; run: () => void; disabled?: string }
let menuHost: HTMLElement | null = null;
export function contextMenu(x: number, y: number, items: MenuItem[]): void {
  menuHost?.remove();
  const from = opener() ?? new DOMRect(x, y, 1, 1);
  /** The menu goes back where it came from. */
  const dismiss = () => { if (menuHost?.isConnected) { shrinkTo(menuHost, 'menus', from); menuHost.remove(); } };
  menuHost = document.createElement('div');
  menuHost.className = 'context-menu';
  menuHost.setAttribute('role', 'menu');
  const w = 260;
  menuHost.style.left = `${Math.min(x, innerWidth - w - 8)}px`;
  menuHost.style.top = `${Math.max(8, Math.min(y, innerHeight - items.length * 40 - 16))}px`;
  render(html`${items.map((i) => html`<button role="menuitem" ?disabled=${!!i.disabled} title=${i.disabled ?? nothing} @click=${() => { dismiss(); i.run(); }}><span>${i.label}</span>${i.shortcut ? html`<kbd>${i.shortcut}</kbd>` : nothing}</button>`)}`, menuHost);
  document.body.append(menuHost);
  // Wrapped labels make some menus taller than estimated, so keep the drawn one inside the window.
  menuHost.style.top = `${Math.max(8, Math.min(y, innerHeight - menuHost.offsetHeight - 8))}px`;
  Object.assign(menuHost.style, { maxHeight: 'calc(100vh - 16px)', overflowY: 'auto' });
  growFrom(menuHost, 'menus', from);
  (menuHost.querySelector('button:not([disabled])') as HTMLElement | null)?.focus();
  const off = (e: Event) => { if (!menuHost?.contains(e.target as Node)) { dismiss(); document.removeEventListener('pointerdown', off, true); } };
  document.addEventListener('pointerdown', off, true);
  menuHost.addEventListener('keydown', (e) => {
    const btns = [...menuHost!.querySelectorAll('button:not([disabled])')] as HTMLElement[];
    const i = btns.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') dismiss();
    if (e.key === 'ArrowDown') { btns[(i + 1) % btns.length]?.focus(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { btns[(i - 1 + btns.length) % btns.length]?.focus(); e.preventDefault(); }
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
  if (d < 3600) return `${Math.floor(d / 60)} min ago`;
  if (d < 86400) return `${Math.floor(d / 3600)} h ago`;
  if (d < 86400 * 30) return `${Math.floor(d / 86400)} days ago`;
  return formatTime(seconds * 1000);
}

export function record(kind: string, detail: string): void {
  history.add(kind, detail);
}
