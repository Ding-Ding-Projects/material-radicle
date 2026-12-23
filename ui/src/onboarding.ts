// First-run setup: choose where the data comes from, a look and a language, then start.
import { html, render, nothing } from 'lit';
import { settings } from './settings';
import { btn, select, textField, toggle } from './c';
import { refresh } from './load';

let step = 0;
let host: HTMLElement | null = null;

export function startOnboarding(): void {
  host = document.createElement('div');
  document.body.append(host);
  draw();
}

function finish() {
  settings.set({ onboarded: true });
  host?.remove();
  refresh();
}

function draw() {
  if (!host) return;
  const s = settings.get();
  const steps = [
    { title: 'Welcome to Material Radicle', body: html`<p>Browse Radicle repositories, issues and patches from any Radicle node. This takes about a minute, and you can change everything later in Settings.</p>` },
    { title: 'Where should the data come from?', body: html`
      ${textField('Radicle HTTP API address', s.apiBase, (v) => settings.set({ apiBase: v.trim() }), { placeholder: 'Leave empty to use this page’s address', supporting: 'For your own node this is usually http://127.0.0.1:8080' })}
      ${toggle('Look around with demo data instead', s.demo, (v) => { settings.set({ demo: v }); draw(); }, 'Sample repositories, clearly labelled.')}` },
    { title: 'Choose a look and a language', body: html`
      ${select('Look', s.look, [['modern', 'Modern (Material 3)'], ['plain', 'Plain (stock controls, saves memory)']], (v) => { settings.set({ look: v as any }); draw(); })}
      ${select('Language', s.language, [['en', 'English'], ['yue', '廣東話'], ['both', 'Both · 雙語']], (v) => { settings.set({ language: v as any }); draw(); })}` },
    { title: 'All set', body: html`<p>Press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> any time to search everything. The 🐤 tab shows what the app is doing right now.</p>` },
  ];
  const cur = steps[step];
  render(html`<div class="scrim onboarding-scrim"><div class="onboarding" role="dialog" aria-modal="true" aria-labelledby="ob-title">
    <p class="muted">Step ${step + 1} of ${steps.length}</p>
    <h2 id="ob-title" class="md-typescale-headline-small">${cur.title}</h2>${cur.body}
    <div class="row">${step > 0 ? btn('Back', () => { step--; draw(); }, { kind: 'text' }) : nothing}
      ${step < steps.length - 1 ? btn('Skip setup', finish, { kind: 'text' }) : nothing}
      ${btn(step < steps.length - 1 ? 'Next' : 'Start', () => { if (step < steps.length - 1) { step++; draw(); } else finish(); }, { important: true })}</div>
  </div></div>`, host);
}
