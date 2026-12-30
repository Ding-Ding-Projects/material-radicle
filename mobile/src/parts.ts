// Pieces the phone's own pages share. Rows and buttons are at least 48 px high, for thumbs.
import { nothing, type TemplateResult } from 'lit';
import { html } from '../../ui/src/words';
import { tp } from '../../ui/src/i18n';
import { icon, plain } from '../../ui/src/c';
import { openModal } from '../../ui/src/modal';

export function passField(label: string, value: string, on: (v: string) => void, auto: string, help?: string): TemplateResult {
  const flip = (e: Event) => {
    const b = e.currentTarget as HTMLButtonElement, i = b.parentElement!.querySelector('input')!;
    i.type = i.type === 'password' ? 'text' : 'password';
    b.setAttribute('aria-pressed', String(i.type === 'text'));
  };
  return html`<label class="phone-field"><span>${label}</span><span class="phone-pass"><input type="password" name=${auto} autocomplete=${auto} autocapitalize="off" autocorrect="off" spellcheck="false" data-no-draft required maxlength="1024" .value=${value} @input=${(e: Event) => on((e.target as HTMLInputElement).value)}>
    <button type="button" class="phone-eye" aria-pressed="false" aria-label=${tp('Show what is typed', '顯示打咗乜')} @click=${flip}>${plain() ? tp('Show', '顯示') : icon('visibility')}</button></span>${help ? html`<small>${help}</small>` : nothing}</label>`;
}

export const note = (name: string, text: TemplateResult | string, tone: 'plain' | 'warn' | 'bad' | 'ok' = 'plain', action?: TemplateResult): TemplateResult =>
  html`<div class="phone-note ${tone}" role=${tone === 'bad' ? 'alert' : 'note'}>${icon(name)}<span>${text}</span>${action ?? nothing}</div>`;

export const big = (label: string, on: (e: Event) => void, o: { icon?: string; tonal?: boolean; off?: boolean; why?: string; shine?: boolean } = {}): TemplateResult =>
  html`<button type="button" class="phone-big ${o.tonal ? 'tonal' : ''} ${o.shine ? 'shine' : ''}" ?disabled=${o.off} data-why=${(o.off && o.why) || nothing} @click=${on}>${o.icon ? icon(o.icon) : nothing}<span>${label}</span></button>`;

export interface Row { icon?: string; picture?: string; title: string; detail?: string; href?: string; on?: (e: Event) => void; end?: TemplateResult; bad?: boolean; own?: boolean }
/** Rows in one rounded group. A row is a link, a button or plain text. `own` marks words a person wrote. */
export function rows(list: Row[]): TemplateResult {
  const inside = (r: Row) => html`${r.picture ? html`<img class="phone-thumb" src=${r.picture} alt="">` : r.icon ? html`<span class="phone-mark">${icon(r.icon)}</span>` : nothing}<span class="phone-words"><strong ?data-user-text=${r.own}>${r.title}</strong>${r.detail ? html`<small>${r.detail}</small>` : nothing}</span>`;
  return html`<ul class="phone-rows">${list.map((r) => html`<li class=${r.bad ? 'bad' : ''}>${r.href ? html`<a class="phone-row" href=${r.href}>${inside(r)}</a>` : r.on ? html`<button type="button" class="phone-row" @click=${r.on}>${inside(r)}</button>` : html`<div class="phone-row">${inside(r)}</div>`}${r.end ?? nothing}</li>`)}</ul>`;
}

/** A sheet from the bottom with one action per row. */
export function actionSheet(title: string, list: { icon: string; label: string; run: () => void; bad?: boolean }[]): void {
  const m = openModal(() => html`<div class="sheet-head"><h2 data-user-text>${title}</h2><button class="plain-btn sheet-close" aria-label=${tp('Close', '閂')} @click=${() => m.close()}>×</button></div>
    ${rows(list.map((a) => ({ icon: a.icon, title: a.label, bad: a.bad, on: () => { m.close(); a.run(); } })))}`, { label: title, className: 'sheet phone-sheet' });
}

export const bar = (part: number): TemplateResult => html`<div class="phone-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(part * 100)}><i style="width:${Math.min(100, Math.max(0, part * 100))}%"></i></div>`;
export const size = (n: number): string => (n < 1000 ? `${n} B` : n < 999_500 ? `${Math.round(n / 1000)} KB` : n < 999.5e6 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB` : `${(n / 1e9).toFixed(1)} GB`);
