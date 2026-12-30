// Selecting many rows at once, and doing one thing to all of them with a preview first.
import { nothing, TemplateResult } from 'lit';
import { html } from '../words';
import { btn, progress } from '../c';
import { t, tf } from '../i18n';
import { openModal } from '../modal';
import { superConfirm, toast } from '../ui';

export class Selection {
  ids = new Set<string>();
  private anchor = '';
  has(id: string) { return this.ids.has(id); }
  /** Click selects one; Shift+click selects the whole range from the last clicked row. */
  toggle(id: string, order: string[], shift = false) {
    const on = !this.ids.has(id);
    let range = [id];
    const a = order.indexOf(this.anchor), b = order.indexOf(id);
    if (shift && a >= 0 && b >= 0) range = order.slice(Math.min(a, b), Math.max(a, b) + 1);
    for (const i of range) on ? this.ids.add(i) : this.ids.delete(i);
    this.anchor = id;
  }
  all(ids: string[]) { for (const i of ids) this.ids.add(i); }
  invert(ids: string[]) { for (const i of ids) this.ids.has(i) ? this.ids.delete(i) : this.ids.add(i); }
  clear() { this.ids.clear(); this.anchor = ''; }
}

export interface BulkAction<T> {
  id: string; label: string; icon?: string; destructive?: boolean;
  /** Why this row is left out, or null when the action applies to it. */
  skip?: (item: T) => string | null;
  run: (items: T[]) => void | Promise<void>;
  /** Changes one row at a time and reports how many succeeded. */
  each?: (item: T) => boolean | Promise<boolean>;
  undo?: (items: T[]) => void;
  /** What to say afterwards, for work that has only been started by then. */
  said?: (count: number) => string;
}

export function plan<T>(items: T[], action: BulkAction<T>): { doing: T[]; skipped: { item: T; why: string }[] } {
  const doing: T[] = [], skipped: { item: T; why: string }[] = [];
  for (const item of items) { const why = action.skip?.(item) ?? null; if (why) skipped.push({ item, why }); else doing.push(item); }
  return { doing, skipped };
}

export async function runBulk<T>(action: BulkAction<T>, items: T[], title: (item: T) => string, done: () => void): Promise<void> {
  const { doing, skipped } = plan(items, action);
  const go = await new Promise<boolean>((resolve) => {
    let answer = false;
    const m = openModal(() => html`<h2 class="md-typescale-headline-small">${action.label}</h2>
      <p role="status">${tf('bulk.willChange', { selected: items.length, changing: doing.length })}</p>
      <ul class="bulk-preview">${doing.slice(0, 50).map((i) => html`<li>${title(i)}</li>`)}${doing.length > 50 ? html`<li>${tf('bulk.more', { count: doing.length - 50 })}</li>` : nothing}</ul>
      ${skipped.length ? html`<p><strong>${tf('bulk.skipped', { count: skipped.length })}</strong></p><ul class="bulk-preview">${skipped.slice(0, 50).map((s) => html`<li>${title(s.item)}: ${s.why}</li>`)}</ul>` : nothing}
      <div class="row">${btn(t('action.cancel'), () => m.close(), { kind: 'text' })}${btn(action.label, () => { answer = true; m.close(); }, { disabled: !doing.length, why: t('bulk.nothing') })}</div>`,
      { label: action.label, onClose: () => resolve(answer) });
  });
  if (!go) return;
  if (action.destructive && !(await superConfirm(tf('bulk.rows', { count: doing.length }), String(doing.length), action.label))) return;
  if (action.each) {
    let ok = 0, at = 0, stop = false;
    const m = openModal(() => html`<h2>${action.label}</h2>${progress()}<p role="status">${tf('bulk.progress', { done: at, of: doing.length })}</p>${btn(t('action.cancel'), () => { stop = true; }, { kind: 'text' })}`, { label: action.label, onClose: () => { stop = true; } });
    for (const i of doing) {
      if (stop) break;
      try { if (await action.each(i)) ok++; } catch { /* counted as not done */ }
      at++; m.redraw();
      await Promise.resolve();
    }
    m.close();
    toast(tf('bulk.result', { ok, failed: at - ok, left: doing.length - at }), { tone: ok === doing.length ? 'info' : 'error' });
  } else {
    await action.run(doing);
    toast(action.said?.(doing.length) ?? tf('bulk.done', { count: doing.length }), action.undo ? { action: t('bulk.undo'), onAction: () => { action.undo!(doing); done(); }, timeout: 10000 } : {});
  }
  done();
}

export function rowCheck(sel: Selection, id: string, order: string[], label: string, update: () => void): TemplateResult {
  return html`<input type="checkbox" class="row-check" aria-label=${tf('bulk.select', { name: label })} .checked=${sel.has(id)}
    @click=${(e: MouseEvent) => { sel.toggle(id, order, e.shiftKey); update(); }}>`;
}

export function bulkBar<T>(o: { sel: Selection; page: T[]; matches: T[]; idOf: (i: T) => string; title: (i: T) => string; actions: BulkAction<T>[]; update: () => void }): TemplateResult {
  const { sel, page, matches, idOf, update } = o;
  const chosen = matches.filter((i) => sel.has(idOf(i)));
  const act = (fn: () => void) => () => { fn(); update(); };
  return html`<div class="bulk-bar" role="group" aria-label=${t('bulk.title')}>
    <span role="status">${tf('bulk.selected', { count: chosen.length })}</span>
    ${btn(tf('bulk.page', { count: page.length }), act(() => sel.all(page.map(idOf))), { kind: 'text' })}
    ${btn(tf('bulk.every', { count: matches.length }), act(() => sel.all(matches.map(idOf))), { kind: 'text' })}
    ${btn(t('bulk.invert'), act(() => sel.invert(page.map(idOf))), { kind: 'text' })}
    ${chosen.length ? html`${btn(t('bulk.none'), act(() => sel.clear()), { kind: 'text' })}
      ${o.actions.map((a) => btn(a.label, () => void runBulk(a, chosen, o.title, () => { sel.clear(); update(); }), { kind: a.destructive ? 'outlined' : 'tonal', icon: a.icon }))}` : nothing}
  </div>`;
}
