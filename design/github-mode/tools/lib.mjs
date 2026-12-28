// Shared parts for the boards with GitHub words. They are the main app's parts, with this mode's page
// names and the few pieces only it has.
import { app as frame, avatar, badge, btn, ic, panel as pane, resetDelay, row, subTabs, v } from '../../tools/lib.mjs';
export * from '../../tools/lib.mjs';

/** A panel that can be linked to by its title. */
export const panel = (title, body, o = {}) => pane(title, body, { ...(title && !title.includes('<') ? { id: title.replace(/ /g, '-').toLowerCase() } : {}), ...o });
export const PAGES = [['Home', 'home', 'Dashboard'], ['Repositories', 'folder_open', 'Code'], ['Notifications', 'notifications', 'Notifications'], ['Local clones', 'account_tree', ''], ['Server', 'dns', 'Your-Server'], ['Profile', 'account_circle', 'Profile'], ['Right now', 'contact_support', ''], ['History', 'history', ''], ['Help', 'menu_book', ''], ['Settings', 'settings', 'Main']];
/** What the same rail says with Radicle words. The Settings board swaps between the two. */
export const RADICLE_NAMES = { Home: 'Home', Repositories: 'Repositories', Notifications: 'Inbox', 'Local clones': 'Git', Server: 'Nodes', Profile: 'Identity' };
/** The app frame. nav: active page name. tabs: every open tab. tab: active tab. live: names follow the board's own switch. */
export const app = (o, body) => frame({ find: 'Search or jump to…', busy: '1 working', now: '#', access: '', bell: 'Notifications.dc.html', me: 'Profile', fab: 'New-Repository', more: 'Command-Palette', pages: PAGES, ...o,
  allTabs: [...(o.tabs ?? ['Home', 'Repositories', 'Notifications', 'Server', 'Settings'])], name: (n) => (o.live && RADICLE_NAMES[n] ? `{{ nav_${n.replace(' ', '_')} }}` : n) }, body);
/** The repository header: maintainer and name, visibility, then Watch, Fork, Mirror and Favourite. */
export const repoHead = (active) => { resetDelay(); return `<header style="display:flex;flex-wrap:wrap;align-items:center;gap:10px 12px"><h1 style="margin:0;flex:1 1 300px;min-width:0;display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;font-size:22px;line-height:30px;font-weight:500">${avatar('demo-alice', 28)}<a class="inline" href="Profile.dc.html" style="text-decoration:none">demo-alice</a><span aria-hidden="true" style="color:${v('on-surface-variant')}">/</span><strong style="font-weight:700">demo-garden</strong>${badge('Public')}</h1>
${row(count('Watch', 'visibility', null) + count('Fork', 'fork_right', '3') + count('Mirrored', 'content_copy', '42', true) + btn('Favourite', { kind: 'outlined', icon: 'star' }))}</header>
${subTabs('Repository', [['Code', 'code', 0, 'Code'], ['Issues', 'adjust', 2, 'Issues'], ['Pull requests', 'merge', 2, 'Pull-Requests'], ['Forks', 'fork_right', 3], ['Activity', 'bolt'], ['Mirrors', 'dns'], ['Local clone', 'account_tree'], ['Settings', 'settings', 0, 'Repository-Settings']], active)}`; };
/** An outlined button with a count beside it. */
export const count = (l, icon, n, on) => `<button type="button" class="b"${on ? ' aria-pressed="true"' : ''} style="min-height:40px;padding:0 ${n ? 8 : 16}px 0 16px;border-radius:20px;border:1px solid ${v('outline-variant')};background:transparent;color:${v('on-surface-variant')};font:inherit;font-size:14px;font-weight:500;display:inline-flex;align-items:center;gap:8px;white-space:nowrap">${ic(icon, 20)}${l}${n ? `<span style="min-width:26px;padding:3px 8px;border-radius:12px;background:${v('surface-container-highest')};color:${v('on-surface')};font-size:12px">${n}</span>` : ''}</button>`;
/** A row title that opens another board. */
export const link = (t, to, extra = '') => `<a class="hit" href="${to ? to + '.dc.html' : '#'}" style="display:inline-flex;align-items:center;font-weight:600;font-size:15px;color:${v('on-surface')};text-decoration:none;overflow-wrap:anywhere;${extra}">${t}</a>`;
/** One plain sentence where Radicle and GitHub really differ. */
export const truth = (t) => `<div style="display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:1.45;color:${v('on-surface-variant')}">${ic('info', 18)}<span style="flex:1;min-width:0">${t}</span></div>`;
