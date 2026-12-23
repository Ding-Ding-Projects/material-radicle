// The accessibility tools: text size, contrast, focus ring, target size, motion and reading the
// page aloud, in one panel that opens from the title bar or with Alt+Shift+A.
import { html, nothing } from 'lit';
import { settings, defaults } from './settings';
import { t, tf } from './i18n';
import { btn, toggle, icon, plain } from './c';
import { openModal, Modal } from './modal';
import { record, voices, pickVoice } from './ui';
import { applyVocabulary } from './vocab';

let modal: Modal | null = null;

/** Passages of the open page. Anything typed, coded or secret is left out. */
export function readable(root: ParentNode | null = document.getElementById('content')): string[] {
  if (!root) return [];
  return [...root.querySelectorAll<HTMLElement>('h1, h2, h3, p, li, dt, dd')]
    .filter((el) => !el.closest('pre, code, kbd, input, textarea, [data-secret], .cli-output, .hunk, .job-steps') && !el.querySelector('p, li, input, textarea, code, pre'))
    .map((el) => el.textContent?.replace(/\s+/g, ' ').trim() ?? '')
    .filter(Boolean);
}

export const canSpeak = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';

export function readAloud(): void {
  if (!canSpeak()) return;
  const s = settings.effective();
  speechSynthesis.cancel();
  const lang = s.language === 'yue' && !s.schoolMode ? 'yue' : 'en';
  for (const text of readable()) {
    const u = new SpeechSynthesisUtterance(applyVocabulary(text));
    const voice = pickVoice(lang);
    if (voice) u.voice = voice;
    u.lang = lang === 'yue' ? 'zh-HK' : 'en-CA';
    u.rate = s.narrationRate;
    u.pitch = s.narrationPitch;
    speechSynthesis.speak(u);
  }
}

/** Hiding the button takes a second, explicit yes. Cancel holds the focus. */
export function setAccessButton(on: boolean): Promise<void> {
  if (on) { settings.set({ accessButton: true }); record('setting', 'accessibility button shown'); return Promise.resolve(); }
  return new Promise((resolve) => {
    openModal((m) => html`<h2>${t('a11y.hide.title')}</h2><p>${t('a11y.hide.body')}</p>
      <div class="row"><button type="button" class="pill" autofocus @click=${() => m.close()}>${t('action.cancel')}</button>
      <button type="button" class="pill danger" data-hide @click=${() => { settings.set({ accessButton: false }); record('setting', 'accessibility button hidden'); m.close(); }}>${t('a11y.hide.yes')}</button></div>`,
      { label: t('a11y.hide.title'), className: 'sheet access-confirm', alert: true, onClose: () => resolve() });
  });
}

const step = (by: number) => {
  settings.set({ fontScale: Math.round((settings.get().fontScale + by) * 10) / 10 });
  record('setting', 'text size');
};

export function openAccess(): void {
  if (modal) return;
  const off = settings.subscribe(() => modal?.redraw());
  modal = openModal((m) => {
    const s = settings.get();
    const speech = canSpeak();
    const flag = (label: string, on: boolean, key: 'contrast' | 'strongFocus' | 'largeTargets') => toggle(t(label), on, (v) => { settings.set({ [key]: v }); record('setting', key); });
    const list = speech ? voices() : [];
    return html`<div class="sheet-head"><h2>${t('a11y.title')}</h2><button type="button" class="sheet-close" aria-label=${t('action.close')} @click=${() => m.close()}>×</button></div>
      <div class="access-row"><span>${t('a11y.textSize')}</span><button type="button" class="pill" aria-label=${t('a11y.smaller')} ?disabled=${s.fontScale <= 0.8} @click=${() => step(-0.1)}>−</button><output aria-live="polite">${Math.round(s.fontScale * 100)}%</output><button type="button" class="pill" aria-label=${t('a11y.bigger')} ?disabled=${s.fontScale >= 1.6} @click=${() => step(0.1)}>+</button></div>
      ${flag('set.contrast', s.contrast, 'contrast')}
      ${flag('set.ring', s.strongFocus, 'strongFocus')}
      ${flag('set.targets', s.largeTargets, 'largeTargets')}
      ${toggle(t('a11y.motion'), s.reducedMotion === 'on', (v) => { settings.set({ reducedMotion: v ? 'on' : 'system' }); record('setting', 'reduced motion'); })}
      <h3>${t('a11y.read')}</h3>
      ${speech ? html`<div class="row">${btn(t('a11y.start'), readAloud, { kind: 'tonal', icon: 'play_arrow' })}${btn(t('a11y.pause'), () => speechSynthesis.pause(), { kind: 'text', icon: 'pause' })}${btn(t('a11y.resume'), () => speechSynthesis.resume(), { kind: 'text' })}${btn(t('a11y.stop'), () => speechSynthesis.cancel(), { kind: 'text', icon: 'stop' })}</div>
        <p class="help">${tf('a11y.paragraphs', { count: readable().length })}</p>
        <label class="access-row"><span>${t('set.voiceEn')}</span><select class="field" @change=${(e: Event) => settings.set({ narrationVoiceEn: (e.target as HTMLSelectElement).value })}><option value="">${t('set.voice.auto')}</option>${list.filter((v) => /^en/i.test(v.lang)).map((v) => html`<option value=${v.voiceURI} .selected=${v.voiceURI === s.narrationVoiceEn}>${v.name}</option>`)}</select></label>
        <label class="access-row"><span>${t('set.rate')}</span><input type="range" min="0.5" max="2" step="0.1" .value=${String(s.narrationRate)} @change=${(e: Event) => settings.set({ narrationRate: Number((e.target as HTMLInputElement).value) })}><output>${s.narrationRate}x</output></label>`
        : html`<p class="why">${t('a11y.noSpeech')}</p>`}
      <p class="help">${t('a11y.private')}</p>
      <details><summary>${t('a11y.keys')}</summary><dl class="faq">
        <dt><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd></dt><dd>${t('a11y.keys.search')}</dd>
        <dt><kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>A</kbd></dt><dd>${t('a11y.keys.tools')}</dd>
        <dt><kbd>Ctrl</kbd>+<kbd>W</kbd> / <kbd>Esc</kbd></dt><dd>${t('a11y.keys.close')}</dd>
        <dt><kbd>Tab</kbd> / <kbd>←</kbd> <kbd>→</kbd></dt><dd>${t('a11y.keys.move')}</dd></dl></details>
      <div class="row access-end">${btn(t('a11y.reset'), () => { const d = defaults; settings.set({ fontScale: d.fontScale, contrast: false, strongFocus: false, largeTargets: false, reducedMotion: d.reducedMotion, accessButton: true, narrationRate: 1, narrationVoiceEn: '', narrationVoiceYue: '' }); record('setting', 'accessibility reset'); }, { kind: 'text', icon: 'undo' })}
        ${s.accessButton ? btn(t('a11y.hide'), () => { void setAccessButton(false); }, { kind: 'text' }) : nothing}</div>`;
  }, { label: t('a11y.title'), className: 'sheet access', onClose: () => { modal = null; off(); if (canSpeak()) speechSynthesis.cancel(); } });
}

/** The title bar button. Hidden only when the person said so. */
export function accessButton() {
  if (!settings.get().accessButton) return nothing;
  return html`<button type="button" class="access-btn" style="-webkit-app-region: no-drag" aria-label=${t('a11y.button')} title="${t('a11y.button')} (Alt+Shift+A)" aria-haspopup="dialog" @click=${openAccess}>${plain() ? t('a11y.button') : icon('accessibility_new')}</button>`;
}
