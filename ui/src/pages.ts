import { phone } from './phone';

// Every destination the app has. The rail, the bottom bar, the tabs, the catalog and the command
// palette all read this list, so a new page appears in all of them at once.
export interface Page { id: string; key: string; icon: string; emojiOnly?: string; group: PageGroup }

/** The headings the catalog files the pages under. */
export type PageGroup = 'work' | 'node' | 'mine' | 'app';
export const PAGE_GROUPS: PageGroup[] = ['work', 'node', 'mine', 'app'];

const EVERY: Page[] = [
  { id: 'home', key: 'nav.home', icon: 'home', group: 'work' },
  { id: 'repos', key: 'nav.repos', icon: 'folder_open', group: 'work' },
  { id: 'inbox', key: 'nav.inbox', icon: 'inbox', group: 'work' },
  { id: 'notifications', key: 'nav.notifications', icon: 'notifications', group: 'work' },
  { id: 'git', key: 'nav.git', icon: 'account_tree', group: 'work' },
  { id: 'github-sync', key: 'nav.githubSync', icon: 'cloud_sync', group: 'work' },
  { id: 'storage', key: 'nav.storage', icon: 'enhanced_encryption', group: 'work' },
  { id: 'backup', key: 'nav.backup', icon: 'backup', group: 'node' },
  { id: 'tools', key: 'nav.tools', icon: 'handyman', group: 'work' },
  { id: 'draw', key: 'nav.draw', icon: 'draw', group: 'work' },
  { id: 'extensions', key: 'nav.extensions', icon: 'extension', group: 'node' },
  { id: 'nodes', key: 'nav.nodes', icon: 'hub', group: 'node' },
  { id: 'ci', key: 'nav.ci', icon: 'fact_check', group: 'node' },
  { id: 'identity', key: 'nav.identity', icon: 'fingerprint', group: 'node' },
  { id: 'signin', key: 'nav.account', icon: 'account_circle', group: 'node' },
  { id: 'connect', key: 'nav.hosts', icon: 'lan', group: 'node' },
  { id: 'accounts', key: 'nav.accounts', icon: 'switch_account', group: 'node' },
  { id: 'explore', key: 'nav.explore', icon: 'travel_explore', group: 'node' },
  { id: 'appearance', key: 'nav.appearance', icon: 'palette', group: 'mine' },
  { id: 'locks', key: 'nav.locks', icon: 'lock', group: 'mine' },
  { id: 'tickets', key: 'nav.tickets', icon: 'support_agent', group: 'mine' },
  { id: 'authenticator', key: 'nav.authenticator', icon: 'key', group: 'mine' },
  { id: 'activity', key: 'activity.nav', icon: 'monitor_heart', emojiOnly: '🐤', group: 'app' },
  { id: 'meter', key: 'nav.meter', icon: 'timelapse', group: 'app' },
  { id: 'history', key: 'nav.history', icon: 'history', group: 'app' },
  { id: 'changelog', key: 'nav.changelog', icon: 'update', group: 'app' },
  { id: 'updates', key: 'nav.updates', icon: 'system_update_alt', group: 'app' },
  { id: 'questions', key: 'nav.questions', icon: 'quiz', group: 'app' },
  { id: 'problems', key: 'nav.problems', icon: 'bug_report', group: 'app' },
  { id: 'data', key: 'nav.data', icon: 'folder_managed', group: 'app' },
  { id: 'help', key: 'nav.help', icon: 'menu_book', group: 'app' },
  { id: 'settings', key: 'nav.settings', icon: 'settings', group: 'app' },
];

export const PAGES: Page[] = [...EVERY.filter((p) => !phone()?.leftOut.pages.includes(p.id)), ...(phone()?.pages ?? [])];

/** The rail stays short: the everyday pages, then More, with the page of what is going on, the account and Settings at the foot.
 * Every other page is in More, in Search and, once opened, in the tabs. */
export const RAIL = ['home', 'repos', ...(phone()?.pages.map((p) => p.id) ?? []), 'inbox', 'notifications', 'git', 'storage', 'tools', 'nodes'];
export const RAIL_FOOT = ['activity', 'signin', 'settings'];

/** The destinations kept in the bottom bar on a narrow window; the rest are behind More. */
export const BOTTOM_BAR = phone()?.bar ?? ['home', 'repos', 'inbox', 'notifications'];
