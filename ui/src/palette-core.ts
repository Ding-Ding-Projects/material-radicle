// The search window: one list of commands, given by whichever program opens it.
import { nothing } from 'lit';
import { t } from './i18n';
import { settings } from './settings';
import { openModal, Modal } from './modal';
import { newSearch, searchBox, filterBy } from './regex/search-box';
import { remember, withRecents, Command } from './command-list';
import { activeItems as itemsNow } from './views/settings-items';
import { otherName } from './words';
import { html } from './words';

let modal: Modal | null = null;
let search = newSearch();
let sel = 0;

/** What can be found, and anything that arrives later (it is told to draw again). */
export interface PaletteSource { commands(): Command[]; more?(redraw: () => void): void }

export function openPaletteWith(source: PaletteSource): void {
  if (modal) return;
  search = newSearch();
  sel = 0;
  const run = (c: Command) => { modal?.close(); remember(c.id); c.run(); };
  const redraw = () => modal?.redraw();
  let unsubscribe = () => {};
  modal = openModal(() => {
    const all = source.commands();
    const ordered = search.text ? all.map((command) => ({ command, recent: false })) : withRecents(all, settings.get().recentCommands);
    const shownText = ({ command: c }: { command: Command }) => `${t(`command.group.${c.group}`)} ${c.label} ${c.detail ?? ''}`;
    const found = filterBy(search, ordered, (x) => `${shownText(x)} ${x.command.words ?? ''}`, redraw);
    const list = found.items.slice(0, 80);
    const direct = new Set(filterBy(search, list, shownText, redraw).items);
    sel = Math.min(sel, Math.max(0, list.length - 1));
    const move = (to: number) => {
      sel = Math.max(0, Math.min(to, list.length - 1));
      redraw();
      document.getElementById(`cmd-${sel}`)?.scrollIntoView({ block: 'nearest' });
    };
    return html`<div @keydown=${(e: KeyboardEvent) => {
      if (!(e.target as HTMLElement).closest('.search-row') && !(e.target as HTMLElement).closest('[role="listbox"]')) return;
      if ((e.target as HTMLElement).closest('.palette-control')) return; // arrows belong to the control
      if (e.key === 'ArrowDown') { move(sel + 1); e.preventDefault(); }
      if (e.key === 'ArrowUp') { move(sel - 1); e.preventDefault(); }
      if (e.key === 'Enter' && list[sel] && !(e.target as HTMLElement).closest('button, md-filter-chip, .palette-control')) { e.preventDefault(); run(list[sel].command); }
    }}>
      <div class="sheet-head">${searchBox({ label: t('palette.placeholder'), state: search, onChange: () => { sel = 0; redraw(); }, id: 'palette-input' })}
        <button class="plain-btn sheet-close" aria-label=${t('action.close')} @click=${() => modal?.close()}>×</button></div>
      <ul role="listbox" aria-label=${t('palette.placeholder')}>${list.map((x, n) => { const { command: c, recent } = x; return html`<li role="option" id="cmd-${n}" tabindex="-1" aria-selected=${String(n === sel)} class=${n === sel ? 'sel' : ''} @click=${() => run(c)}>
        <span class="group">${recent ? t('command.recent') : t(`command.group.${c.group}`)}</span>${valueControl(c, redraw) ?? html`<span class="label">${c.label}</span>`}${c.detail ? html`<span class="detail">${c.detail}</span>` : nothing}${search.text && c.other && !direct.has(x) ? html`<span class="detail also-called">${otherName(c.other)}</span>` : nothing}</li>`; })}</ul>
      <p class="muted" role="status">${found.pending ? t('regex.running') : list.length ? '' : t('command.none')}</p></div>`;
  }, { label: t('palette.placeholder'), className: 'palette', onClose: () => { modal = null; unsubscribe(); } });
  unsubscribe = settings.subscribe(redraw);
  focusInput();
  source.more?.(redraw);
}

/**
 * A setting found by a search is changed where it is found: the row holds the same control as the
 * settings page, so validation, saving and history are the same.
 */
function valueControl(c: Command, redraw: () => void) {
  if (!search.text || !c.id.startsWith('setting:')) return undefined;
  const item = itemsNow().find((i) => `setting:${i.id}` === c.id);
  return item && html`<div class="label palette-control" @click=${(e: Event) => e.stopPropagation()}><span>${c.label}</span> ${item.control(settings.get(), redraw)}</div>`;
}

function focusInput(): void {
  requestAnimationFrame(() => document.getElementById('palette-input')?.focus());
}
