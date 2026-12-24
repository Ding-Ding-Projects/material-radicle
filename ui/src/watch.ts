// Watch a repository: the app checks its peers' refs every 30 seconds while it is open and
// tells you when one changes. Watches are saved on this device.
import { zh } from './cantonese';
import { api } from './api';
import { t } from './i18n';
import { toast, narrate } from './ui';
import { notifications } from './notifications';

const KEY = 'material-radicle.watches.v1';
type Watch = { rid: string; name: string; seen: Record<string, string> };

export function watches(): Watch[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
function save(list: Watch[]) { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50))); }
export function isWatching(rid: string) { return watches().some((w) => w.rid === rid); }
export function toggleWatch(rid: string, name: string) {
  const list = watches();
  if (list.some((w) => w.rid === rid)) save(list.filter((w) => w.rid !== rid));
  else save([...list, { rid, name, seen: {} }]);
}

async function tick() {
  const list = watches();
  if (!list.length) return;
  for (const w of list) {
    try {
      const remotes = await api.remotes(w.rid);
      const now: Record<string, string> = {};
      for (const r of remotes) for (const [b, sha] of Object.entries(r.heads)) now[`${r.alias ?? r.id.slice(0, 8)}/${b}`] = sha;
      const changed = Object.keys(w.seen).length ? Object.entries(now).filter(([k, v]) => w.seen[k] !== v).map(([k]) => k) : [];
      w.seen = now;
      if (changed.length) {
        const msg = `${w.name}: ${changed.slice(0, 3).join(', ')}${changed.length > 3 ? ` and ${changed.length - 3} more` : ''} changed`;
        const said = zh(msg);
        toast(said, { action: t('action.open'), onAction: () => (location.hash = `#/repo/${encodeURIComponent(w.rid)}/peers`), timeout: 12000 });
        narrate(said);
        notifications.add({ source: 'watch', tone: 'info', title: said, href: `#/repo/${encodeURIComponent(w.rid)}/peers` });
      }
    } catch { /* node unreachable this time; try again next tick */ }
  }
  save(list);
}

export function startWatching() { tick(); setInterval(tick, 30_000); }
