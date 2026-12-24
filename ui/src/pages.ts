// Every destination the app has. The rail, the bottom bar, the tabs, the catalog and the command
// palette all read this list, so a new page appears in all of them at once.
export interface Page { id: string; key: string; icon: string; emojiOnly?: string }

export const PAGES: Page[] = [
  { id: 'home', key: 'nav.home', icon: 'home' },
  { id: 'repos', key: 'nav.repos', icon: 'folder_open' },
  { id: 'inbox', key: 'nav.inbox', icon: 'inbox' },
  { id: 'notifications', key: 'nav.notifications', icon: 'notifications' },
  { id: 'git', key: 'nav.git', icon: 'account_tree' },
  { id: 'github-sync', key: 'nav.githubSync', icon: 'cloud_sync' },
  { id: 'storage', key: 'nav.storage', icon: 'enhanced_encryption' },
  { id: 'tools', key: 'nav.tools', icon: 'handyman' },
  { id: 'draw', key: 'nav.draw', icon: 'draw' },
  { id: 'extensions', key: 'nav.extensions', icon: 'extension' },
  { id: 'nodes', key: 'nav.nodes', icon: 'hub' },
  { id: 'ci', key: 'nav.ci', icon: 'fact_check' },
  { id: 'identity', key: 'nav.identity', icon: 'fingerprint' },
  { id: 'signin', key: 'nav.account', icon: 'account_circle' },
  { id: 'connect', key: 'nav.hosts', icon: 'lan' },
  { id: 'appearance', key: 'nav.appearance', icon: 'palette' },
  { id: 'locks', key: 'nav.locks', icon: 'lock' },
  { id: 'tickets', key: 'nav.tickets', icon: 'support_agent' },
  { id: 'authenticator', key: 'nav.authenticator', icon: 'key' },
  { id: 'confusion', key: 'confusion.title', icon: 'help', emojiOnly: '🐤' },
  { id: 'history', key: 'nav.history', icon: 'history' },
  { id: 'changelog', key: 'nav.changelog', icon: 'update' },
  { id: 'updates', key: 'nav.updates', icon: 'system_update_alt' },
  { id: 'questions', key: 'nav.questions', icon: 'quiz' },
  { id: 'problems', key: 'nav.problems', icon: 'bug_report' },
  { id: 'data', key: 'nav.data', icon: 'folder_managed' },
  { id: 'help', key: 'nav.help', icon: 'menu_book' },
  { id: 'settings', key: 'nav.settings', icon: 'settings' },
];

/** The destinations kept in the bottom bar on a narrow window; the rest are behind More. */
export const BOTTOM_BAR = ['home', 'repos', 'inbox', 'notifications'];
