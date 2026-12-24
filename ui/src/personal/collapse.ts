// Filter rows and statistics that fold away. They start folded, remember what the person chose,
// and a folded row always says which filters are still hiding things.
import { html, nothing, TemplateResult } from 'lit';
import { createStore, obj } from './store';
import { tp } from '../i18n';

export const collapsed = createStore<Record<string, boolean>>('material-radicle.collapsed.v1', (raw) =>
  Object.fromEntries(Object.entries(obj(raw)).filter(([, v]) => typeof v === 'boolean').slice(0, 100)) as Record<string, boolean>);

export const isOpen = (id: string) => collapsed.get()[id] === true;

export function collapsible(id: string, title: string, active: { label: string; clear: () => void }[], body: () => TemplateResult, update: () => void): TemplateResult {
  const open = isOpen(id);
  return html`<div class="collapsible">
    <div class="collapsible-bar">
      <button class="collapsible-toggle" aria-expanded=${String(open)} aria-controls=${`fold-${id}`} @click=${() => { collapsed.update((c) => ({ ...c, [id]: !open })); update(); }}><span aria-hidden="true">${open ? '▾' : '▸'}</span> ${title}</button>
      ${active.length ? html`<span class="active-filters" role="status">${tp('Filtering by', '篩選緊')}: ${active.map((a) => html`<button class="active-filter" aria-label=${`${tp('Remove filter', '移除篩選')}: ${a.label}`} @click=${() => { a.clear(); update(); }}>${a.label} ×</button>`)}</span>` : nothing}
    </div>
    <div id=${`fold-${id}`} ?hidden=${!open}>${open ? body() : nothing}</div></div>`;
}
