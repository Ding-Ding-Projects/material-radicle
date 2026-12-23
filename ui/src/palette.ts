// Ctrl+Shift+F: one search over pages, settings, repositories and actions. Settings results are
// live controls, and picking a page result jumps straight to it.
import { html, render, nothing } from 'lit';
import { PAGES, openEveryTab } from './shell';
import { t } from './i18n';
import { settings } from './settings';
import { api, RepoSummary } from './api';
import { matcher, newSearch } from './views/search';

interface Item { group: string; label: string; detail?: string; run: () => void; toggle?: boolean }
let host: HTMLElement | null = null;
let repos: RepoSummary[] = [];

function items(): Item[] {
  const s = settings.get();
  const go = (h: string) => () => { location.hash = h; close(); };
  return [
    ...PAGES.map((p) => ({ group: 'Pages', label: p.emojiOnly ? `${p.emojiOnly} ${t(p.key)}` : t(p.key), run: go(`#/${p.id}`) })),
    { group: 'Settings', label: 'Plain look', detail: s.look === 'plain' ? 'On' : 'Off', toggle: true, run: () => settings.set({ look: s.look === 'plain' ? 'modern' : 'plain' }) },
    { group: 'Settings', label: 'Dark theme', detail: s.theme, toggle: true, run: () => settings.set({ theme: s.theme === 'dark' ? 'light' : 'dark' }) },
    { group: 'Settings', label: 'Demo data', detail: s.demo ? 'On' : 'Off', toggle: true, run: () => { settings.set({ demo: !s.demo }); location.reload(); } },
    { group: 'Settings', label: 'Language: English', run: () => settings.set({ language: 'en' }) },
    { group: 'Settings', label: 'Language: Cantonese', run: () => settings.set({ language: 'yue' }) },
    { group: 'Settings', label: 'Language: both', run: () => settings.set({ language: 'both' }) },
    { group: 'Settings', label: 'Action sounds', detail: s.sounds ? 'On' : 'Off', toggle: true, run: () => settings.set({ sounds: !s.sounds }) },
    { group: 'Settings', label: 'Reduce motion', detail: s.reducedMotion, toggle: true, run: () => settings.set({ reducedMotion: s.reducedMotion === 'on' ? 'system' : 'on' }) },
    { group: 'Settings', label: 'Connection address', run: go('#/settings/connection') },
    { group: 'Settings', label: 'Personal wording file', run: go('#/settings/wording') },
    { group: 'Settings', label: 'Schedules', run: go('#/settings/schedules') },
    { group: 'Actions', label: t('action.openEveryTab'), run: () => { openEveryTab(); close(); } },
    ...repos.map((r) => ({ group: 'Repositories', label: r.name, detail: r.rid, run: go(`#/repo/${encodeURIComponent(r.rid)}/source`) })),
  ];
}

let q = newSearch();
let sel = 0;

function close() { host?.remove(); host = null; }

function draw() {
  if (!host) return;
  const m = matcher(q);
  const list = items().filter((i) => m.test(`${i.group} ${i.label} ${i.detail ?? ''}`)).slice(0, 40);
  sel = Math.min(sel, Math.max(0, list.length - 1));
  render(html`<div class="scrim" @click=${(e: Event) => e.target === e.currentTarget && close()}>
    <div class="palette" role="dialog" aria-modal="true" aria-label="Search everything">
      <input class="palette-input" autofocus placeholder=${t('palette.placeholder')} .value=${q.text}
        @input=${(e: Event) => { q.text = (e.target as HTMLInputElement).value; sel = 0; draw(); }}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === 'Escape') close();
          if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, list.length - 1); draw(); e.preventDefault(); }
          if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); draw(); e.preventDefault(); }
          if (e.key === 'Enter' && list[sel]) { list[sel].run(); draw(); }
        }}>
      <ul role="listbox">${list.map((i, n) => html`<li role="option" aria-selected=${String(n === sel)} class=${n === sel ? 'sel' : ''} @click=${() => { i.run(); draw(); }}>
        <span class="group">${i.group}</span><span class="label">${i.label}</span>${i.detail ? html`<span class="detail">${i.detail}</span>` : nothing}</li>`)}</ul>
      ${list.length ? nothing : html`<p class="muted">Nothing matches.</p>`}
    </div></div>`, host);
  (host.querySelector('.palette-input') as HTMLInputElement)?.focus();
}

export function openPalette(): void {
  if (host) return;
  host = document.createElement('div');
  document.body.append(host);
  q = newSearch();
  sel = 0;
  draw();
  api.repos('all').then((r) => { repos = r; draw(); }, () => {});
}
