// The history page: search, filter by action and date, put a value back, label, export and tidy up.
import { nothing } from 'lit';
import { html } from '../words';
import { history, HistoryEntry, MAX_HISTORY } from '../history';
import { restore, canRestore } from '../records/track';
import { Selection, bulkBar, rowCheck, BulkAction } from '../records/selection';
import { Range, inRange, rangeFields } from '../records/filters';
import { newSearch, searchBox, filterBy } from '../regex/search-box';
import { pageHeader, card, empty } from './parts';
import { btn, chip } from '../c';
import { t, tf, hasKey } from '../i18n';
import { formatTime, toast, confirm, promptText } from '../ui';
import { exportData } from '../exports';

const search = newSearch();
const range: Range = { from: '', to: '' };
const kinds = new Set<string>();
const sel = new Selection();
let open = '';
let shown = 100;

const day = (ms: number) => formatTime(ms, { zone: false }).slice(0, 10);
const kindName = (k: string) => (hasKey(`history.kind.${k}`) ? t(`history.kind.${k}`) : k);
export function lineText(e: HistoryEntry): string {
  if (!e.key) return e.detail;
  return tf('history.changed', { name: hasKey(`history.key.${e.key}`) ? t(`history.key.${e.key}`) : e.key });
}
const value = (v: unknown) => (typeof v === 'string' ? v || '""' : JSON.stringify(v));
const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** For a group of settings, only the parts that differ: one "path: value" line each. */
export function changedParts(mine: unknown, other: unknown, path = ''): string[] {
  if (JSON.stringify(mine) === JSON.stringify(other)) return [];
  if (isMap(mine) && isMap(other)) return [...new Set([...Object.keys(mine), ...Object.keys(other)])].flatMap((k) => changedParts(mine[k], other[k], path ? `${path}.${k}` : k));
  return [path ? `${path}: ${mine === undefined ? '-' : value(mine)}` : value(mine)];
}
const shownValue = (mine: unknown, other: unknown) => html`${(changedParts(mine, other).join('\n') || value(mine))}`;

export function filterHistory(list: HistoryEntry[], chosen: Set<string>, r: Range): HistoryEntry[] {
  return list.filter((e) => (!chosen.size || chosen.has(e.kind)) && inRange(day(e.at), r));
}

export function historyView(update: () => void) {
  const all = history.all();
  const counts = new Map<string, number>();
  for (const e of all) counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);
  const found = filterBy(search, filterHistory(all, kinds, range), (e) => `${lineText(e)} ${e.detail} ${e.label ?? ''} ${kindName(e.kind)}`, update);
  const page = found.items.slice(0, shown);
  const order = page.map((e) => e.id);
  const current = all.find((e) => e.id === open);
  const exportRows = (rows: HistoryEntry[]) => exportData('history', rows.map(({ at, kind, detail, label, key, before, after }) => ({ time: new Date(at).toISOString(), kind, detail, label, key, before, after })));
  const actions: BulkAction<HistoryEntry>[] = [
    { id: 'export', label: t('action.export'), icon: 'download', run: exportRows },
    {
      id: 'delete', label: t('history.delete'), icon: 'delete', destructive: true,
      skip: (e) => (e.label ? t('history.keepLabelled') : null),
      run: (items) => { removed = history.remove(new Set(items.map((e) => e.id))); },
      undo: () => history.putBack(removed),
    },
  ];
  let removed: HistoryEntry[] = [];
  let lastDay = '';
  return html`${pageHeader(t('nav.history'), t('history.about'), html`
      ${btn(t('history.export'), () => exportRows(found.items), { kind: 'tonal', icon: 'download', disabled: !found.items.length, why: t('history.noExport') })}
      ${btn(t('history.tidy'), async () => {
        const cut = Date.now() - 30 * 86_400_000;
        const old = new Set(all.filter((e) => e.at < cut && !e.label).map((e) => e.id));
        if (!old.size) return toast(t('history.tidy.none'));
        if (!(await confirm(t('history.tidy'), tf('history.tidy.body', { count: old.size })))) return;
        const gone = history.remove(old);
        update();
        toast(tf('bulk.done', { count: gone.length }), { action: t('bulk.undo'), onAction: () => { history.putBack(gone); update(); }, timeout: 10000 });
      }, { kind: 'text' })}`)}
    <div class="records-layout"><div>
      ${card(html`${searchBox({ label: t('history.search'), state: search, onChange: update })}
        ${rangeFields(range, day(Date.now()), update)}
        <div class="chip-row" role="group" aria-label=${t('history.actions')}>${[...counts].map(([k, n]) => chip(`${kindName(k)} ${n}`, kinds.has(k), () => { kinds.has(k) ? kinds.delete(k) : kinds.add(k); update(); }))}</div>`)}
      ${card(html`<h2 class="md-typescale-title-large">${t('history.changes')} <span class="muted">${tf('history.of', { shown: found.items.length, all: all.length })}</span></h2>
        ${page.length ? html`${bulkBar({ sel, page, matches: found.items, idOf: (e) => e.id, title: (e) => `${formatTime(e.at, { zone: false })} ${lineText(e)}`, actions, update })}
        <ol class="history" data-user-text>${page.map((e) => {
          const d = day(e.at);
          const head = d !== lastDay ? html`<li class="history-day">${d}</li>` : nothing;
          lastDay = d;
          return html`${head}<li data-m="history:${e.id}" class=${open === e.id ? 'sel' : ''}>${rowCheck(sel, e.id, order, lineText(e), update)}
            <time datetime=${new Date(e.at).toISOString()}>${formatTime(e.at, { date: false, zone: false })}</time>
            <button class="history-line" aria-expanded=${String(open === e.id)} @click=${() => { open = open === e.id ? '' : e.id; update(); }}>${lineText(e)}${e.label ? html` <span class="badge">${e.label}</span>` : nothing}</button></li>`;
        })}</ol>
        ${found.items.length > shown ? btn(t('history.more'), () => { shown += 100; update(); }, { kind: 'text' }) : nothing}`
        : empty(all.length ? t('history.noMatch') : t('history.nothing'), 'history')}`)}
    </div><aside>
      ${current ? card(html`<h2 class="md-typescale-title-medium">${lineText(current)}</h2>
        <dl class="facts"><dt>${t('history.when')}</dt><dd>${formatTime(current.at, { seconds: true })}</dd><dt>${t('history.what')}</dt><dd>${current.key ? lineText(current) : current.detail}</dd>
          ${current.key ? html`<dt>${t('history.before')}</dt><dd><code class="history-value">${shownValue(current.before, current.after)}</code></dd><dt>${t('history.after')}</dt><dd><code class="history-value">${shownValue(current.after, current.before)}</code></dd>` : nothing}</dl>
        <div class="row">${canRestore(current) ? btn(t('history.restore'), () => { if (restore(current)) toast(t('history.restored')); update(); }, { icon: 'restore' }) : html`<p class="help">${t('history.cannotRestore')}</p>`}
        ${btn(t('history.label'), async () => { const v = await promptText(t('history.label'), current.label ?? ''); if (v !== null) { history.setLabel(current.id, v); update(); } }, { kind: 'text', icon: 'label' })}</div>`) : nothing}
      ${card(html`<h2 class="md-typescale-title-medium">${t('history.kept')}</h2>
        <dl class="facts"><dt>${t('history.lines')}</dt><dd>${tf('history.of', { shown: all.length, all: MAX_HISTORY })}</dd>${all.length ? html`<dt>${t('history.oldest')}</dt><dd>${day(all[all.length - 1].at)}</dd>` : nothing}</dl>
        <p class="help">${(globalThis as any).materialRadicle?.records ? t('history.git.desktop') : t('history.git.web')}</p>`)}
    </aside></div>`;
}
