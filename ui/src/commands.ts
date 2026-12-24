// Everything the command palette can do: every page, every setting and every action.
import { openInEditor } from './editor';
import { PAGES } from './pages';
import { TOOLS } from './views/tools/registry';
import { openAccess } from './a11y';
import { settings } from './settings';
import { t, tf, tr } from './i18n';
import { openEveryTab, closeTab, closeOtherTabs, reopenTab, pinTab, tabKey } from './tabs';
import { ITEMS, SECTIONS, sectionTitle } from './views/settings-items';
import { parse } from './router';
import { notifications } from './notifications';
import { exportSettings } from './settings-io';
import { download } from './exports';
import { refresh } from './load';
import { resetLayout, openTabSearch, openLayouts } from './dock';
import { resetBridgeCache } from './bridge';
import type { RepoSummary } from './api';
import { inWords, otherMode } from './words';
import { switchWords } from './views/words-setting';

export interface Command { id: string; group: 'pages' | 'settings' | 'actions' | 'repos'; label: string; detail?: string; words?: string; other?: string; run: () => void }

const go = (hash: string) => () => { location.hash = hash; };
const both = (key: string) => `${tr(key, 'en')} ${tr(key, 'yue')}`;

/** Every command, indexed by both sets of words. `other` is its name under the words not on screen. */
export function buildCommands(repos: RepoSummary[] = [], extra: { newTab?: () => void } = {}): Command[] {
  const list = () => commandsNow(repos, extra);
  const others = new Map(inWords(otherMode(), list).map((c) => [c.id, c]));
  return list().map((c) => {
    const o = others.get(c.id);
    if (!o || c.group === 'repos') return c;
    return { ...c, words: `${c.words ?? ''} ${o.label} ${o.words ?? ''}`, other: o.label !== c.label ? o.label : undefined };
  });
}

function commandsNow(repos: RepoSummary[], extra: { newTab?: () => void }): Command[] {
  const s = settings.get();
  const here = () => tabKey(parse());
  const action = (id: string, key: string, run: () => void): Command => ({ id: `action:${id}`, group: 'actions', label: t(key), words: both(key), run });
  return [
    ...PAGES.map((p): Command => ({ id: `page:${p.id}`, group: 'pages', label: p.emojiOnly ? `${p.emojiOnly} ${t(p.key)}` : t(p.key), words: both(p.key), run: go(`#/${p.id}`) })),
    ...TOOLS.map((x): Command => ({ id: `tool:${x.id}`, group: 'pages', label: t(x.titleKey), detail: t('nav.tools'), words: `${both(x.titleKey)} ${x.about.join(' ')} ${x.words}`, run: go(`#/tools/${x.id}`) })),
    ...SECTIONS.map((id): Command => ({ id: `section:${id}`, group: 'settings', label: sectionTitle(id), words: both(`settings.section.${id}`), run: go(`#/settings/${id}`) })),
    ...ITEMS.map((i): Command => ({ id: `setting:${i.id}`, group: 'settings', label: t(i.label), detail: sectionTitle(i.section), words: `${both(i.label)} ${i.help ? both(i.help) : ''}`, run: go(`#/settings/${i.section}/${i.id}`) })),
    ...ITEMS.filter((i) => i.flip).map((i): Command => {
      const on = i.flip!.get(s);
      return { id: `flip:${i.id}`, group: 'actions', label: tf(on ? 'command.turnOff' : 'command.turnOn', { name: t(i.label) }), words: both(i.label), run: () => i.flip!.set(!i.flip!.get(settings.get())) };
    }),
    ...(['en', 'yue', 'both'] as const).map((v) => action(`language-${v}`, `command.language.${v}`, () => settings.set({ language: v }))),
    action('accessibility', 'a11y.button', openAccess),
    action('motion-editor', 'motion.title', () => { location.hash = '#/settings/motion'; }),
    action('theme-dark', 'command.theme.dark', () => settings.set({ theme: 'dark' })),
    action('theme-light', 'command.theme.light', () => settings.set({ theme: 'light' })),
    action('theme-system', 'command.theme.system', () => settings.set({ theme: 'system' })),
    ...(['github', 'radicle'] as const).filter((w) => w !== s.words).map((w) => action(`words-${w}`, `words.command.${w}`, () => switchWords(w))),
    action('look', 'command.look', () => settings.set({ look: settings.get().look === 'plain' ? 'modern' : 'plain' })),
    ...(extra.newTab ? [action('new-tab', 'tabs.new', extra.newTab)] : []),
    action('every-tab', 'action.openEveryTab', openEveryTab),
    action('close-tab', 'tabs.close', () => closeTab(here())),
    action('close-others', 'tabs.closeOthers', () => closeOtherTabs(here())),
    action('reopen-tab', 'tabs.reopen', reopenTab),
    action('pin-tab', 'command.pin', () => pinTab(here())),
    action('open-editor', 'command.editor.open', () => void openInEditor(here().startsWith('git/') ? here().slice(4) : '')),
    action('layout-reset', 'command.layout.reset', resetLayout),
    action('layout-find', 'command.layout.find', openTabSearch),
    action('layout-save', 'command.layout.save', openLayouts),
    action('mark-read', 'notices.markAll', () => notifications.markAllRead()),
    action('export-settings', 'set.export', () => download('material-radicle-settings.json', exportSettings(), 'application/json')),
    action('import-settings', 'set.import', go('#/settings/data/backup')),
    action('reload-data', 'set.api.reload', () => { resetBridgeCache(); refresh(); }),
    action('reload-page', 'command.reload', () => location.reload()),
    ...repos.map((r): Command => ({ id: `repo:${r.rid}`, group: 'repos', label: r.name, detail: r.rid, run: go(`#/repo/${encodeURIComponent(r.rid)}/source`) })),
  ];
}

export function remember(id: string): void {
  settings.set({ recentCommands: [id, ...settings.get().recentCommands.filter((x) => x !== id)].slice(0, 8) });
}

/** With nothing typed, the recently used commands come first, newest first. */
export function withRecents(list: Command[], recent: string[]): { command: Command; recent: boolean }[] {
  const first = recent.map((id) => list.find((c) => c.id === id)).filter((c): c is Command => !!c);
  return [...first.map((command) => ({ command, recent: true })), ...list.filter((c) => !first.includes(c)).map((command) => ({ command, recent: false }))];
}
