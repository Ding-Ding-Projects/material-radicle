// The app's personal features for the other two programs: the deploy app and the website. They are
// the same modules the main app runs, so the accessibility tools, the search, the right-click menu,
// the colour picker, the appearance editor, the locks, the narrator and the rest behave alike.
import { html, nothing, render, TemplateResult } from 'lit';
import appCss from '../styles/app.css?inline';
import shellCss from '../styles/shell.css?inline';
import recordsCss from '../styles/records.css?inline';
import modernCss from '../styles/modern.css?inline';
import wordsCss from '../styles/words.css?inline';
import personalCss from '../styles/personal.css?inline';
import tokensCss from '../styles/material-tokens.css?inline';
import materialCss from '../styles/material.css?inline';
import meterCss from '../styles/meter.css?inline';
import plainCss from '../../public/plain.css?inline';
import companionCss from './companion.css?inline';
import { settings, Settings } from '../settings';
import { applyTheme, watchSystem } from '../theme';
import { tp, t, tf } from '../i18n';
import { btn, icon, plain } from '../c';
import { openModal, Modal } from '../modal';
import { aidStrip } from '../personal/aids';
import { accessButton, openAccess, readAloud } from '../a11y';
import { contextMenu, copy, formatTime, MenuItem, sound, superConfirm, toast, narrate } from '../ui';
import { installPersonal, elementMenu } from '../personal/install';
import { appearanceView, locksView } from '../personal/pages';
import { ticketsView } from '../personal/tickets';
import { logoSrc, logoStore, setShippedLogo } from '../personal/logo';
import { mark } from '../personal/locks';
import { setWays } from '../personal/explainer';
import { openPaletteWith } from '../palette-core';
import type { Command } from '../command-list';
import { activeItems, activeSections, limitItems, sectionTitle } from '../views/settings-items';
import { settingsView } from '../views/settings';
import { changelogView } from '../views/changelog';
import { historyView } from '../views/history';
import { questionsView } from '../views/questions';
import { installMeter, meterCard, meterView, METER_NAME } from '../meter/view';
import { curious } from '../curious';
import { trackSettings } from '../records/track';
import { setTour, startTour, TourStep } from '../records/tour';
import { SHORTCUTS, pressed, shortcut } from '../records/shortcuts';
import { saveVocabulary } from '../vocab';
import { celebrate } from '../celebrate';
import { scopeCss } from './scope-css';
import { tabItems, tabKeys } from './tabs';

export { curious, meterCard, settings, applyTheme, toast, narrate, sound, contextMenu, startTour, openAccess, mark, tp, readAloud, superConfirm };
export { bulkBar, rowCheck, Selection } from '../records/selection';
export { keepTabs, tabRow, tabItems } from './tabs';
export type { Settings, Command, MenuItem, TourStep };

export interface CompanionHost {
  /** The address of the program's own mark. */
  logo?: string;
  /** Settings that do something in this program, by id. */
  items: string[];
  /** The program's own entries in the search. */
  commands(): Command[];
  /** Entries that arrive later; told to draw again when they do. */
  more?(redraw: () => void): void;
  /** Its own right-click entries for what was clicked, before the shared ones. */
  menu?(target: Element): MenuItem[];
  tour: TourStep[];
  /** Where a greyed-out control sends people. */
  ways?(reason: string): { label: string; href: string }[];
  /** Opens a shared page, for example "settings/access/contrast". */
  open(page: string): void;
  /** Called after a shared setting changed. */
  changed(s: Settings, keys: (keyof Settings)[]): void;
  redraw(): void;
  /** Text size is applied by the host when its own sizes are fixed. */
  scale?(by: number): void;
}

/** The elements the shared style sheet may touch. */
export const ROOTS = ['.companion', '.modal-host', '.context-menu', '.float-panel', '.explainer', '.toast-host', '.tour-card', '.tour-ring', '.guide-panel', '.celebrate', '.plain-dialog', 'md-dialog', '.tidy-note'];

let host: CompanionHost;

export const PAGES: Record<string, { icon: string; title: () => string; view: (params: string[], update: () => void) => TemplateResult }> = {
  settings: { icon: 'tune', title: () => tp('Personal settings', '個人設定'), view: (p, u) => settingsView(p, u) as TemplateResult },
  appearance: { icon: 'palette', title: () => tp('Appearance', '外觀'), view: (_p, u) => appearanceView(u) },
  locks: { icon: 'lock', title: () => tp('Locks', '鎖'), view: (_p, u) => locksView(u) },
  tickets: { icon: 'support_agent', title: () => tp('Support tickets', '支援單'), view: (p, u) => ticketsView(p, u) as TemplateResult },
  changelog: { icon: 'update', title: () => t('nav.changelog'), view: (_p, u) => changelogView(u, false) as TemplateResult },
  questions: { icon: 'quiz', title: () => t('nav.questions'), view: (p, u) => questionsView(p, u) as TemplateResult },
  meter: { icon: 'timelapse', title: METER_NAME, view: (_p, u) => meterView(u) },
  history: { icon: 'history', title: () => t('nav.history'), view: (_p, u) => historyView(u) as TemplateResult },
};

/** Draws one shared page into an element. Answers false when it is not one of them. */
export function showPage(into: HTMLElement, path: string): boolean {
  const [name, ...params] = path.replace(/^#?\/?/, '').split('/').map(decodeURIComponent);
  const page = Object.hasOwn(PAGES, name) ? PAGES[name] : undefined;
  if (!page) return false;
  const update = () => { if (into.isConnected) showPage(into, path); };
  render(html`<div class="companion-page">${page.view(params, update)}</div>`, into);
  return true;
}

function commands(): Command[] {
  const go = (page: string) => () => host.open(page);
  const act = (id: string, label: string, run: () => void): Command => ({ id: `action:${id}`, group: 'actions', label, run });
  return [
    ...host.commands(),
    ...Object.entries(PAGES).map(([id, p]): Command => ({ id: `page:${id}`, group: 'pages', label: p.title(), run: go(id) })),
    ...activeSections().map((id): Command => ({ id: `section:${id}`, group: 'settings', label: sectionTitle(id), run: go(`settings/${id}`) })),
    ...activeItems().map((i): Command => ({ id: `setting:${i.id}`, group: 'settings', label: t(i.label), detail: sectionTitle(i.section), run: go(`settings/${i.section}/${i.id}`) })),
    act('accessibility', t('a11y.button'), openAccess),
    act('tour', t('tour.take'), () => startTour(0)),
    act('read', t('a11y.read'), readAloud),
    act('look', t('command.look'), () => settings.set({ look: settings.get().look === 'plain' ? 'modern' : 'plain' })),
    act('dark', t('command.theme.dark'), () => settings.set({ theme: 'dark' })),
    act('light', t('command.theme.light'), () => settings.set({ theme: 'light' })),
    act('reload', t('command.reload'), () => location.reload()),
  ];
}
export const openSearch = (): void => openPaletteWith({ commands, more: (redraw) => host.more?.(redraw) });

/** The two buttons every page shows: search and accessibility tools. */
export const topButtons = (): TemplateResult => html`<span class="companion companion-buttons">
  <button type="button" class="companion-search" @click=${openSearch} title="${t('palette.placeholder')} (${shortcut('palette')})" aria-keyshortcuts="Control+Shift+F">${plain() ? nothing : icon('search')}<span>${t('palette.placeholder')}</span><kbd>${shortcut('palette')}</kbd></button>
  ${accessButton()}</span>`;
/** The mark the person chose, or the program's own. */
export const mark32 = (): TemplateResult => html`<img class="companion-mark" alt="" width="28" height="28" src=${logoSrc()}>`;

function menuFor(target: Element): MenuItem[] {
  const link = target.closest('a[href]') as HTMLAnchorElement | null;
  const selected = getSelection()?.toString();
  const tab = target.closest<HTMLElement>('[data-tab]');
  if (tab) return tabItems(tab.dataset.tab!);
  return [
    ...(host.menu?.(target) ?? []),
    ...(selected ? [{ label: t('menu.copySelection'), shortcut: 'Ctrl+C', run: () => void copy(selected, 'Selection') }] : []),
    ...(link ? [{ label: t('action.open'), run: () => link.click() }] : []),
    ...elementMenu(target),
    { label: t('palette.placeholder'), shortcut: shortcut('palette'), run: openSearch },
    { label: t('a11y.button'), shortcut: shortcut('access'), run: openAccess },
    { label: tp('Personal settings', '個人設定'), run: () => host.open('settings') },
    { label: t('command.reload'), shortcut: 'F5', run: () => location.reload() },
  ];
}

export function startCompanion(h: CompanionHost): void {
  host = h;
  if (h.logo) setShippedLogo(h.logo);
  limitItems(h.items);
  setTour(h.tour);
  if (h.ways) setWays(h.ways);
  const sheet = document.createElement('style');
  sheet.id = 'modern-look';
  sheet.textContent = scopeCss([tokensCss, appCss, shellCss, recordsCss, modernCss, wordsCss, personalCss, materialCss, meterCss].join('\n'), ROOTS);
  const plainSheet = document.createElement('style');
  plainSheet.id = 'plain-look';
  plainSheet.textContent = scopeCss(plainCss, ROOTS);
  const own = document.createElement('style');
  own.textContent = companionCss;
  document.head.append(sheet, plainSheet, own);
  const paint = () => { applyTheme(); h.scale?.(settings.effective().fontScale); };
  paint();
  watchSystem();
  trackSettings();
  settings.subscribe((s, keys) => { paint(); h.changed(s, keys); h.redraw(); });
  setInterval(paint, 60_000); // schedules can switch looks while the page is open
  installPersonal(h.redraw);
  installMeter(h.redraw, () => h.open('meter'));
  addEventListener('vocabulary-changed', () => h.redraw());
  addEventListener('keydown', (e) => {
    const run = { palette: openSearch, access: openAccess }[pressed(e) ?? ''];
    if (run) { e.preventDefault(); run(); } else if (tabKeys(e)) e.preventDefault();
  });
  addEventListener('contextmenu', (e) => {
    const target = e.target as Element;
    if (target.closest('input, textarea, iframe, md-outlined-text-field')) return;
    e.preventDefault();
    const box = target.getBoundingClientRect();
    // The keyboard menu key reports no pointer position, so the menu opens beside the focused element.
    contextMenu(e.clientX || box.left, e.clientY || box.bottom, menuFor(target));
  });
  // A personal wording file can be dropped anywhere on the page.
  addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  addEventListener('drop', async (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (!file || e.defaultPrevented) return;
    e.preventDefault();
    if (!/json$/i.test(file.name + file.type)) return;
    const r = saveVocabulary(await file.text());
    if (r.ok) celebrate(r.vocabulary.name);
    else { sound('invalid'); toast(tp(`The dropped file was not used: ${r.error}`, `冇用到拖入嚟嘅檔案：${r.error}`), { tone: 'error' }); }
  });
}

export { SHORTCUTS };

/** The mark, only when the person chose their own. */
export const ownMark = (): TemplateResult | undefined => (logoStore.get().src ? mark32() : undefined);
/** The time beside the title, for the time awareness aid. */
export const clock = (): TemplateResult | typeof nothing => (settings.effective().adhd.timeAwareness ? html`<span class="companion-clock">${formatTime(Date.now(), { date: false })}</span>` : nothing);
export const aids = (update: () => void) => { const strip = aidStrip(update); return strip === nothing ? nothing : html`<div class="companion">${strip}</div>`; };

/** One setting with its name and explanation, for the first run. */
export function settingRow(id: string): TemplateResult | typeof nothing {
  const item = activeItems().find((i) => i.id === id);
  if (!item) return nothing;
  return html`<div class="setup-row"><span>${t(item.label)}</span>${item.control(settings.get(), () => host.redraw())}</div>`;
}

/** A first run of a few steps. Closing it half way keeps the place; the tour is offered at the end. */
export function setup(steps: { title: () => string; body: () => TemplateResult }[], done: () => void): void {
  let step = Math.min(settings.get().setupStep, steps.length - 1);
  let finished = false;
  const off = settings.subscribe(() => modal.redraw());
  const to = (n: number) => { step = n; settings.set({ setupStep: n }); modal.redraw(); };
  const modal: Modal = openModal((m) => {
    const last = step === steps.length - 1;
    return html`<p class="muted">${tf('ob.step', { step: step + 1, of: steps.length })}</p>
      <h2 class="md-typescale-headline-small">${steps[step].title()}</h2>${steps[step].body()}
      <div class="row">${step ? btn(t('ob.back'), () => to(step - 1), { kind: 'text' }) : nothing}${last ? nothing : btn(t('ob.skip'), () => m.close(), { kind: 'text' })}
        ${btn(last ? t('ob.start') : t('ob.next'), () => { if (last) { finished = true; m.close(); } else to(step + 1); }, { important: true })}</div>`;
  }, { label: steps[0].title(), className: 'onboarding', onClose: () => {
    off();
    settings.set({ onboarded: true, ...(finished ? { setupStep: 0 } : {}) });
    done();
    if (finished && !settings.get().tourDone) toast(t('tour.offer'), { action: t('tour.take'), onAction: () => startTour(0), timeout: 12000 });
  } });
}
