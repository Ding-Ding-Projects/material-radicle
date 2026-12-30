// The app frame: title bar, navigation rail or bottom bar, tabs, content and keyboard shortcuts.
import { exploreView, publicBanner } from './views/explore';
import { accountsView } from './views/accounts';
import { extensionsView } from './views/extensions';
import { toolsView } from './views/tools';
import { openInEditor } from './editor';
import { render, nothing, TemplateResult } from 'lit';
import { settings, SHIPPED_NAME } from './settings';
import { t, tf, tParts } from './i18n';
import { parse, Location } from './router';
import { icon, plain } from './c';
import { setRerender } from './load';
import { jobs } from './jobs';
import { isDemo } from './api';
import { bridgeAvailable, onAvailability } from './bridge';
import { contextMenu, copy, toast, sound, formatTime } from './ui';
import { PAGES, BOTTOM_BAR, RAIL, RAIL_FOOT, Page } from './pages';
import { tabKey, ensureTab, closeTab, reopenTab, openEveryTab } from './tabs';
import { drawView } from './views/draw';
import { syncDock, dockMenu, openLayouts, openTabSearch, resetLayout, scrollTop } from './dock';
import { openCatalog } from './catalog';
import { openPalette } from './palette';
import { drafts } from './drafts';
import { notifications, feedFromJobs } from './notifications';
import { homeView } from './views/home';
import { reposView } from './views/repos';
import { repoView } from './views/repo';
import { nodesView, identityView, inboxView } from './views/node';
import { ciView } from './views/ci';
import { settingsView } from './views/settings';
import { accessButton, openAccess } from './a11y';
import { confusionView } from './views/confusion';
import { meterView, installMeter } from './meter/view';
import { updatesView, updateBanner } from './views/updates';
import { questionsView } from './views/questions';
import { problemsView } from './views/problems';
import { dataFolderView } from './views/data-folder';
import { backupView } from './views/backup';
import { changelogView } from './views/changelog';
import { historyView } from './views/history';
import { helpView } from './views/help';
import { pressed, shortcut } from './records/shortcuts';
import { trackSettings } from './records/track';
import { startTidy } from './records/tidy';
import { startUpdates } from './records/update-state';
import { startProblemLog } from './records/problem-state';
import { history } from './history';
import { ITEMS } from './views/settings-items';
import { notificationsView } from './views/notifications';
import { gitView } from './views/git';
import { githubSyncView } from './views/github-sync/view';
import { storageView } from './views/storage/view';
import { userView } from './views/user';
import { setupBanner } from './setup';
import { copyLink } from './share';
// Host pages: account and connections.
import { accountView } from './views/signin';
import { connectView } from './views/connect';
import { html } from './words';
import { glideMarks, moving } from './motion/list';
import { changeScreen, scrollFor, watchPresses } from './motion/screens';
import { useAppMotion } from './motion/setup';
import { appearanceView, locksView } from './personal/pages';
import { ticketsView } from './personal/tickets';
import { authenticatorView, stopCamera, onScreen as authenticatorOnScreen } from './personal/authenticator';
import { installPersonal, elementMenu } from './personal/install';
import { aidStrip } from './personal/aids';
import { logoSrc } from './personal/logo';
import { phone } from './phone';

export { PAGES, type Page } from './pages';
export { initTabs, closeTab, openEveryTab } from './tabs';

const desktop = (globalThis as any).materialRadicle?.window as undefined | { minimize(): void; maximize(): void; close(): void };
let root: HTMLElement;
let current: Location = parse();
const narrowQuery = typeof matchMedia === 'function' ? matchMedia('(max-width: 700px)') : undefined;

function content(l: Location): TemplateResult {
  const own = phone()?.view(l, draw);
  if (own) return own;
  switch (l.name) {
    case 'home': return homeView(draw);
    case 'repos': return reposView(draw);
    case 'repo': return repoView(l.params, draw);
    case 'inbox': return inboxView();
    case 'notifications': return notificationsView(draw);
    case 'git': return gitView(l.params, draw);
    case 'github-sync': return githubSyncView(draw);
    case 'storage': return storageView(l.params, draw);
    case 'user': return userView(l.params, draw);
    case 'tools': return toolsView(l.params);
    case 'draw': return drawView(draw);
    case 'extensions': return extensionsView(draw);
    case 'nodes': return nodesView(draw);
    case 'ci': return ciView(draw);
    case 'identity': return identityView(draw);
    // Host pages: account and connections.
    case 'signin': return accountView(draw);
    case 'connect': return connectView(draw);
    case 'accounts': return accountsView(draw);
    case 'explore': return exploreView();
    case 'appearance': return appearanceView(draw);
    case 'locks': return locksView(draw);
    case 'tickets': return ticketsView(l.params, draw);
    case 'authenticator': return authenticatorView(draw);
    case 'activity': return confusionView();
    case 'meter': return meterView(draw);
    case 'updates': return updatesView();
    case 'questions': return questionsView(current.params, draw);
    case 'problems': return problemsView();
    case 'data': return dataFolderView();
    case 'backup': return backupView(draw);
    case 'history': return historyView(draw);
    case 'changelog': return changelogView(draw);
    case 'help': return helpView(current.params, draw);
    case 'settings': return settingsView(l.params, draw);
    default: return html`<p>${t('shell.notFound')} <a href="#/home">${t('shell.goHome')}</a></p>`;
  }
}

const isActive = (p: Page) => current.name === p.id || (p.id === 'repos' && current.name === 'repo');

function navLabel(p: Page) {
  if (p.emojiOnly) return html`<span class="nav-label" aria-label=${t(p.key)}>${p.emojiOnly}</span>`;
  const parts = tParts(p.key);
  return html`<span class="nav-label">${parts.primary}${parts.secondary ? html`<small>${parts.secondary}</small>` : nothing}</span>`;
}

function navLink(p: Page) {
  const unread = p.id === 'notifications' ? notifications.unread() : 0;
  return html`<a href="#/${p.id}" class=${isActive(p) ? 'active' : ''} aria-current=${isActive(p) ? 'page' : nothing}>${p.emojiOnly ? nothing : icon(p.icon)}${navLabel(p)}${unread ? html` <span class="nav-count" data-n="unread" aria-label=${tf('notices.unreadCount', { count: unread })}>${unread > 99 ? '99+' : unread}</span>` : nothing}</a>`;
}

const byId = (id: string) => PAGES.find((p) => p.id === id)!;
/** More is marked when the page on screen has no place of its own in the bar. */
const moreButton = (shown: string[]) => html`<button class="more-btn ${shown.some((id) => isActive(byId(id))) ? '' : 'active'}" aria-haspopup="dialog" @click=${openCatalog}>${icon('more_horiz')}<span class="nav-label">${t('shell.more')}</span></button>`;

const wideQuery = typeof matchMedia === 'function' ? matchMedia('(min-width: 1200px)') : undefined;
/** Page names stand beside the icons in a wide window, or as the person last chose with the menu button. */
const railOpen = () => { const r = settings.get().workspace.rail; return r === 'auto' ? !!wideQuery?.matches : r === 'open'; };
const flipRail = () => settings.set({ workspace: { ...settings.get().workspace, rail: railOpen() ? 'closed' : 'open' } });
const menuButton = () => html`<button class="menu-btn" style="-webkit-app-region: no-drag" aria-expanded=${railOpen()} aria-label=${t('shell.names')} title=${t('shell.names')} @click=${flipRail}>${plain() ? '☰' : icon(railOpen() ? 'menu_open' : 'menu')}</button>`;

function rail(): TemplateResult {
  const shown = [...RAIL, ...RAIL_FOOT];
  return html`<nav class="rail ${railOpen() ? 'wide' : ''}" aria-label=${t('shell.nav')}><a class="rail-fab" href="#/git/new" title=${t('repos.new')}>${icon('add')}<span class="nav-label">${t('repos.new')}</span></a>${RAIL.map((id) => navLink(byId(id)))}${moreButton(shown)}<span class="rail-gap"></span>${RAIL_FOOT.map((id) => navLink(byId(id)))}</nav>`;
}

function bottomBar(): TemplateResult {
  return html`<nav class="rail bottom-bar" aria-label=${t('shell.nav')}>${BOTTOM_BAR.map((id) => navLink(byId(id)))}${moreButton(BOTTOM_BAR)}</nav>`;
}

const busyText = () => (jobs.running().length ? html`${icon('sync')} <span>${tf('shell.working', { count: jobs.running().length })}</span>` : nothing);

function titleBar(): TemplateResult {
  const s = settings.effective();
  const unread = notifications.unread();
  return html`<header class="title-bar" style="-webkit-app-region: drag">
    ${narrowQuery?.matches ? nothing : menuButton()}${phone()?.lead(current) ?? nothing}
    <span class="brand">${plain() ? nothing : html`<img src=${logoSrc()} alt="" width="32" height="32">`}<strong>${s.displayName || SHIPPED_NAME}</strong></span>
    ${isDemo() ? html`<span class="demo-pill" title=${t('demo.banner')}>${t('shell.demo')}</span>` : nothing}
    ${s.adhd.timeAwareness ? html`<span class="clock">${formatTime(Date.now(), { date: false })}</span>` : nothing}
    <button class="palette-btn" style="-webkit-app-region: no-drag" @click=${openPalette} title="${t('palette.placeholder')} (Ctrl+Shift+F)" aria-label=${t('palette.placeholder')}>${icon('search')}<span>${t('palette.placeholder')}</span><kbd>Ctrl+Shift+F</kbd></button>
    <span class="busy" aria-live="polite"></span>
    ${accessButton()}
    <a class="bell" style="-webkit-app-region: no-drag" href="#/notifications" aria-label="${t('nav.notifications')}, ${tf('notices.unreadCount', { count: unread })}" title=${t('nav.notifications')}>${plain() ? html`${t('nav.notifications')} (${unread})` : html`${icon('notifications')}${unread ? html`<span class="nav-count" aria-hidden="true">${unread > 99 ? '99+' : unread}</span>` : nothing}`}</a>
    ${desktop ? html`<span class="window-controls" style="-webkit-app-region: no-drag">
      <button aria-label=${t('window.minimise')} @click=${() => desktop.minimize()}>${icon('remove')}</button>
      <button aria-label=${t('window.maximise')} @click=${() => desktop.maximize()}>${icon('crop_square')}</button>
      <button aria-label=${t('action.close')} class="close" @click=${() => desktop.close()}>${icon('close')}</button></span>` : nothing}
  </header>`;
}

/** The workspace actions, at the end of the tab row. A narrow window keeps two and folds the rest. */
function dockTools(): TemplateResult {
  const narrow = !!narrowQuery?.matches;
  const extra = () => [{ label: t('dock.find'), run: openTabSearch }, { label: t('dock.layouts'), run: openLayouts }, { label: t('dock.reset'), run: resetLayout }];
  const menu = (e: Event) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); contextMenu(r.left, r.bottom, [...(narrow ? extra() : []), ...dockMenu(tabKey(current))]); };
  const tool = (label: string, name: string, run: (e: Event) => void, popup: 'dialog' | 'menu' | 'false' = 'dialog') => html`<button class="tab-new" title=${label} aria-label=${label} aria-haspopup=${popup} @click=${run}>${plain() ? label : icon(name)}</button>`;
  return html`<div class="dock-bar">${narrow ? nothing : html`${tool(t('dock.find'), 'manage_search', openTabSearch)}${tool(t('dock.layouts'), 'dashboard', openLayouts)}${tool(t('dock.reset'), 'restart_alt', resetLayout, 'false')}`}${tool(t('tabs.actions'), 'more_vert', menu, 'menu')}${tool(t('tabs.new'), 'add', openCatalog)}</div>`;
}
let bannerClosed = false;

let drawnAt = '';

export function draw(): void {
  // Rows glide only while the same address is redrawn; a new screen has its own movement.
  if (drawnAt === location.hash) moving(root, drawNow);
  else { drawnAt = location.hash; drawNow(); glideMarks(root); }
}

function drawNow(): void {
  const s = settings.effective();
  const narrow = !!narrowQuery?.matches;
  document.documentElement.dataset.page = current.name;
  document.documentElement.lang = s.language === 'yue' && !s.schoolMode ? 'zh-HK' : 'en';
  render(html`<div class="app ${s.adhd.focus ? 'focus-mode' : ''}">
    <a class="skip-link" href="#content" @click=${(e: Event) => { e.preventDefault(); document.getElementById('content')?.focus(); }}>${t('shell.skip')}</a>
    ${titleBar()}
    <div class="body">
      ${narrow ? nothing : rail()}
      <div class="main">
        ${updateBanner()}
        ${publicBanner()}
        ${isDemo() && !bannerClosed ? html`<div class="demo-banner" role="note">${icon('science')}<span class="demo-long" title=${t('demo.banner')}>${t('demo.banner')}</span><span class="demo-short" title=${t('demo.banner')}>${t('shell.demo')}</span><a href="#/connect">${t('banner.connect')}</a><button type="button" aria-label=${t('action.dismiss')} @click=${() => { bannerClosed = true; draw(); }}>×</button></div>` : nothing}
        ${setupBanner()}
        ${aidStrip(draw)}
        <main id="content" class="dock-main" tabindex="-1"><div class="dock-host"></div></main>
      </div>
      ${narrow ? bottomBar() : nothing}
    </div>
  </div>`, root);
  drawBusyOnly();
  syncDock(root.querySelector('.dock-host') as HTMLElement, content, narrow, dockTools);
  queueMicrotask(() => drafts.sync(root));
}

function arrive(): void {
  current = parse();
  ensureTab(tabKey(current));
}

export function startShell(el: HTMLElement): void {
  root = el;
  useAppMotion();
  setRerender(draw);
  addEventListener('records-redraw', draw);
  trackSettings();
  startTidy();
  startUpdates();
  startProblemLog();
  onAvailability(draw);
  void bridgeAvailable();
  drafts.start(root);
  feedFromJobs();
  notifications.subscribe(draw);
  jobs.subscribe(() => { if (current.name === 'activity' || current.name === 'home') draw(); else drawBusyOnly(); });
  history.subscribe(() => { if (current.name === 'history') draw(); });
  settings.subscribe(() => draw());
  narrowQuery?.addEventListener('change', draw);
  wideQuery?.addEventListener('change', draw);
  watchPresses();
  addEventListener('hashchange', () => {
    const left = current.raw;
    const from = drawnAt || `#/${left}`;
    changeScreen(from, location.hash || '#/home', {
      page: frontPage,
      tabs: { from: tabKey(current), to: tabKey(parse()), order: settings.get().openTabs },
      render: (way) => {
        arrive();
        draw();
        if (!authenticatorOnScreen()) stopCamera();
        settle(left, way, from);
      },
    });
  });
  function settle(left: string, way: 'back' | 'other', from: string): void {
    // Nothing to say while the page with the unsent text is still on screen in another panel.
    const onScreen = [...root.querySelectorAll<HTMLElement>('.dock-page')].some((p) => p.dataset.route === left);
    if (left !== current.raw && !onScreen && drafts.has(`${left}::`)) toast(t('draft.kept'));
    // Going back puts the page where it was left, with the keyboard on the row that was opened.
    const opened = way === 'back' ? [...(frontPage()?.querySelectorAll<HTMLAnchorElement>('a[href]') ?? [])].find((a) => a.getAttribute('href') === from) : undefined;
    (opened ?? document.getElementById('content'))?.focus({ preventScroll: true });
    if (way === 'back') frontPage()?.scrollTo?.(0, scrollFor(location.hash));
    else scrollTop();
  }
  addEventListener('vocabulary-changed', () => draw());
  addEventListener('keydown', (e) => {
    const run = { palette: openPalette, access: openAccess, closeTab: () => closeTab(tabKey(current)), reopenTab }[pressed(e) ?? ''];
    if (run) { e.preventDefault(); run(); }
    // Not with Alt: AltGr arrives as Ctrl+Alt and types characters on many keyboards.
    if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'e') { e.preventDefault(); const here = tabKey(current); void openInEditor(here.startsWith('git/') ? here.slice(4) : ''); }
  });
  addEventListener('contextmenu', (e) => {
    const target = e.target as HTMLElement;
    if (target.closest('input, textarea, md-outlined-text-field')) return;
    e.preventDefault();
    const tab = target.closest<HTMLElement>('.dv-tab')?.querySelector<HTMLElement>('.mr-tab[data-key]') ?? target.closest<HTMLElement>('.mr-tab[data-key]');
    const box = target.getBoundingClientRect();
    // The keyboard menu key reports no pointer position, so open beside the focused element.
    const [x, y] = e.clientX || e.clientY ? [e.clientX, e.clientY] : [box.left, box.bottom];
    if (tab) { contextMenu(x, y, dockMenu(tab.dataset.key!)); return; }
    const link = target.closest('a') as HTMLAnchorElement | null;
    const sel = getSelection()?.toString();
    const commit = target.closest('li')?.querySelector<HTMLAnchorElement>('a[href*="/commit/"]');
    const setting = target.closest<HTMLElement>('.setting-item')?.id.replace('setting-', '');
    contextMenu(x, y, [
      ...(commit ? [{ label: t('menu.copyCommit'), run: () => copy(commit.getAttribute('href')!.split('/commit/')[1], 'Commit id') }] : []),
      ...(setting ? [{ label: t('menu.settingLink'), run: () => void copyLink(`#/settings/${ITEMS.find((i) => i.id === setting)?.section}/${setting}`) }] : []),
      ...(sel ? [{ label: t('menu.copySelection'), shortcut: 'Ctrl+C', run: () => copy(sel, 'Selection') }] : []),
      ...(link ? [{ label: t('action.open'), run: () => link.click() }, { label: t('menu.copyLink'), run: () => void copyLink(link.href) }] : []),
      ...elementMenu(target),
      { label: t('palette.placeholder'), shortcut: shortcut('palette'), run: openPalette },
      { label: t('tabs.new'), run: openCatalog },
      { label: t('tabs.close'), shortcut: shortcut('closeTab'), run: () => closeTab(tabKey(current)) },
      { label: t('action.openEveryTab'), run: openEveryTab },
      { label: t('command.reload'), shortcut: 'F5', run: () => location.reload() },
      { label: t('nav.settings'), run: () => (location.hash = '#/settings') },
    ]);
  });
  arrive();
  installPersonal(draw);
  installMeter(() => { if (current.name === 'meter' || current.name === 'home') draw(); });
  draw();
}

/** The docked panel showing the address in the bar. */
function frontPage(hash = location.hash): HTMLElement | undefined {
  const at = hash.replace(/^#\/?/, '') || 'home';
  return [...root.querySelectorAll<HTMLElement>('.dock-page')].find((p) => p.dataset.route === at);
}

/** The only place that draws into .busy; the shell template leaves it empty so two renders never share it. */
function drawBusyOnly(): void {
  const el = root.querySelector('.busy');
  if (el) render(busyText(), el as HTMLElement);
}

export { sound, toast };
