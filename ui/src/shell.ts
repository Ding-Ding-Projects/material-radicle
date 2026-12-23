// The app frame: title bar, navigation rail, browser-style tabs, content, command palette.
import { html, render, nothing, TemplateResult } from 'lit';
import { settings, SHIPPED_NAME } from './settings';
import { t, tParts } from './i18n';
import { parse, Location } from './router';
import { icon, plain } from './c';
import { setRerender } from './load';
import { jobs } from './jobs';
import { isDemo } from './api';
import { bridgeAvailable, onAvailability } from './bridge';
import { contextMenu, copy, toast, sound } from './ui';
import { homeView } from './views/home';
import { reposView } from './views/repos';
import { repoView } from './views/repo';
import { nodesView, identityView, inboxView } from './views/node';
import { settingsView } from './views/settings';
import { confusionView } from './views/confusion';
import { helpView, changelogView, historyView } from './views/help';
import { openPalette } from './palette';
import { gitView } from './views/git';
import { userView } from './views/user';
// Host pages: account and connections.
import { accountView } from './views/signin';
import { connectView } from './views/connect';

export interface Page { id: string; key: string; icon: string; emojiOnly?: string }
export const PAGES: Page[] = [
  { id: 'home', key: 'nav.home', icon: 'home' },
  { id: 'repos', key: 'nav.repos', icon: 'folder_open' },
  { id: 'inbox', key: 'nav.inbox', icon: 'inbox' },
  { id: 'git', key: 'nav.git', icon: 'account_tree' },
  { id: 'nodes', key: 'nav.nodes', icon: 'hub' },
  { id: 'identity', key: 'nav.identity', icon: 'fingerprint' },
  // Host pages: account and connections.
  { id: 'signin', key: 'nav.account', icon: 'account_circle' },
  { id: 'connect', key: 'nav.hosts', icon: 'lan' },
  { id: 'confusion', key: 'confusion.title', icon: 'help', emojiOnly: '🐤' },
  { id: 'history', key: 'nav.history', icon: 'history' },
  { id: 'changelog', key: 'nav.changelog', icon: 'update' },
  { id: 'help', key: 'nav.help', icon: 'menu_book' },
  { id: 'settings', key: 'nav.settings', icon: 'settings' },
];

const desktop = (globalThis as any).materialRadicle?.window as undefined | { minimize(): void; maximize(): void; close(): void };
let root: HTMLElement;
let current: Location = parse();

function tabKey(l: Location): string {
  if (l.name === 'repo') return `repo/${l.params[0]}`;
  if (l.name === 'git' && l.params[0]) return `git/${l.params[0]}`;
  return l.name;
}

function tabTitle(key: string): string {
  if (key.startsWith('repo/')) return key.slice(5).replace(/^rad:/, '').slice(0, 10) + '…';
  if (key.startsWith('git/')) return `Git: ${key.slice(4)}`;
  const p = PAGES.find((x) => x.id === key);
  return p ? (p.emojiOnly ?? t(p.key)) : key;
}

/** Opens every page tab on first run; on update, only pages the strip has never offered. */
export function initTabs(): void {
  const s = settings.get();
  const all = PAGES.map((p) => p.id);
  const fresh = all.filter((id) => !s.everOffered.includes(id) && !s.closedTabs.includes(id));
  settings.set({ openTabs: [...s.openTabs, ...fresh.filter((id) => !s.openTabs.includes(id))], everOffered: [...new Set([...s.everOffered, ...all])] });
}

function ensureTab(key: string): void {
  const s = settings.get();
  if (!s.openTabs.includes(key)) settings.set({ openTabs: [...s.openTabs, key], closedTabs: s.closedTabs.filter((k) => k !== key) });
}

export function closeTab(key: string): void {
  const s = settings.get();
  const idx = s.openTabs.indexOf(key);
  const open = s.openTabs.filter((k) => k !== key);
  settings.set({ openTabs: open, closedTabs: [...new Set([...s.closedTabs, key])] });
  if (tabKey(current) === key) location.hash = '#/' + (open[Math.max(0, idx - 1)] ?? 'home');
  else draw();
}

export function openEveryTab(): void {
  const s = settings.get();
  settings.set({ openTabs: [...new Set([...s.openTabs, ...PAGES.map((p) => p.id)])], closedTabs: [] });
  draw();
}

function content(l: Location): TemplateResult {
  switch (l.name) {
    case 'home': return homeView();
    case 'repos': return reposView(draw);
    case 'repo': return repoView(l.params, draw);
    case 'inbox': return inboxView();
    case 'git': return gitView(l.params, draw);
    case 'user': return userView(l.params);
    case 'nodes': return nodesView(draw);
    case 'identity': return identityView();
    // Host pages: account and connections.
    case 'signin': return accountView(draw);
    case 'connect': return connectView(draw);
    case 'confusion': return confusionView();
    case 'history': return historyView(draw);
    case 'changelog': return changelogView();
    case 'help': return helpView();
    case 'settings': return settingsView(l.params, draw);
    default: return html`<p>That page does not exist. <a href="#/home">Go home</a>.</p>`;
  }
}

function navLabel(p: Page) {
  if (p.emojiOnly) return html`<span class="nav-label" aria-label=${t(p.key)}>${p.emojiOnly}</span>`;
  const parts = tParts(p.key);
  return html`<span class="nav-label">${parts.primary}${parts.secondary ? html`<small>${parts.secondary}</small>` : nothing}</span>`;
}

function titleBar(): TemplateResult {
  const s = settings.effective();
  return html`<header class="title-bar" style="-webkit-app-region: drag">
    <span class="brand">${plain() ? nothing : html`<img src="./icon.svg" alt="" width="24" height="24">`}<strong>${s.displayName}</strong>${s.displayName !== SHIPPED_NAME ? nothing : nothing}</span>
    ${isDemo() ? html`<span class="demo-pill" title=${t('demo.banner')}>Demo data</span>` : nothing}
    ${s.adhd.timeAwareness ? html`<span class="clock">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>` : nothing}
    <button class="palette-btn" style="-webkit-app-region: no-drag" @click=${openPalette} title="Search everything (Ctrl+Shift+F)">${icon('search')}<span>${t('palette.placeholder')}</span><kbd>Ctrl+Shift+F</kbd></button>
    <span class="busy" aria-live="polite">${jobs.running().length ? html`${icon('sync')} ${jobs.running().length} working` : nothing}</span>
    ${desktop ? html`<span class="window-controls" style="-webkit-app-region: no-drag">
      <button aria-label="Minimise" @click=${() => desktop.minimize()}>${icon('remove')}</button>
      <button aria-label="Maximise" @click=${() => desktop.maximize()}>${icon('crop_square')}</button>
      <button aria-label="Close" class="close" @click=${() => desktop.close()}>${icon('close')}</button></span>` : nothing}
  </header>`;
}

function tabStrip(): TemplateResult {
  const s = settings.get();
  const active = tabKey(current);
  const tabs = s.adhd.oneThing ? s.openTabs.filter((k) => k === active) : s.openTabs;
  return html`<div class="tab-strip" role="tablist" aria-label="Open pages">
    ${tabs.map((k) => html`<div class="tab ${k === active ? 'active' : ''}" role="presentation">
      <a role="tab" aria-selected=${String(k === active)} href=${'#/' + (k.startsWith('repo/') ? `repo/${encodeURIComponent(k.slice(5))}/source` : k.startsWith('git/') ? `git/${encodeURIComponent(k.slice(4))}/changes` : k)}>${tabTitle(k)}</a>
      <button class="tab-close" aria-label="Close ${tabTitle(k)}" @click=${() => closeTab(k)}>${icon('close')}</button></div>`)}
    <button class="tab-new" title=${t('action.openEveryTab')} aria-label=${t('action.openEveryTab')} @click=${openEveryTab}>${icon('add')}</button>
  </div>`;
}

export function draw(): void {
  const s = settings.effective();
  ensureTab(tabKey(current));
  render(html`<div class="app ${s.adhd.focus ? 'focus-mode' : ''}">
    ${titleBar()}
    <div class="body">
      <nav class="rail" aria-label="Main">${PAGES.map((p) => html`<a href="#/${p.id}" class=${current.name === p.id || (p.id === 'repos' && current.name === 'repo') ? 'active' : ''} aria-current=${current.name === p.id ? 'page' : nothing}>${p.emojiOnly ? nothing : icon(p.icon)}${navLabel(p)}</a>`)}</nav>
      <div class="main">
        ${tabStrip()}
        ${isDemo() ? html`<div class="demo-banner" role="note">${t('demo.banner')}</div>` : nothing}
        <main id="content" tabindex="-1">${content(current)}</main>
      </div>
    </div>
  </div>`, root);
}

export function startShell(el: HTMLElement): void {
  root = el;
  setRerender(draw);
  onAvailability(draw);
  void bridgeAvailable();
  jobs.subscribe(() => { if (current.name === 'confusion' || current.name === 'home') draw(); else drawBusyOnly(); });
  settings.subscribe(() => draw());
  addEventListener('hashchange', () => { current = parse(); draw(); document.getElementById('content')?.focus({ preventScroll: true }); window.scrollTo(0, 0); });
  addEventListener('vocabulary-changed', () => draw());
  addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'f') { e.preventDefault(); openPalette(); }
    if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'w') { e.preventDefault(); closeTab(tabKey(current)); }
  });
  addEventListener('contextmenu', (e) => {
    const target = e.target as HTMLElement;
    if (target.closest('input, textarea, md-outlined-text-field')) return;
    e.preventDefault();
    const link = target.closest('a') as HTMLAnchorElement | null;
    const sel = getSelection()?.toString();
    contextMenu(e.clientX, e.clientY, [
      ...(sel ? [{ label: 'Copy selection', shortcut: 'Ctrl+C', run: () => copy(sel, 'Selection') }] : []),
      ...(link ? [{ label: 'Open', run: () => link.click() }, { label: 'Copy link', run: () => copy(link.href, 'Link') }] : []),
      { label: 'Search everything', shortcut: 'Ctrl+Shift+F', run: openPalette },
      { label: 'Close this tab', shortcut: 'Ctrl+W', run: () => closeTab(tabKey(current)) },
      { label: t('action.openEveryTab'), run: openEveryTab },
      { label: 'Reload this page', shortcut: 'F5', run: () => location.reload() },
      { label: 'Settings', run: () => (location.hash = '#/settings') },
    ]);
  });
  draw();
}

function drawBusyOnly(): void {
  const el = root.querySelector('.busy');
  if (el) render(jobs.running().length ? html`${icon('sync')} ${jobs.running().length} working` : nothing, el as HTMLElement);
}

export { sound, toast };
