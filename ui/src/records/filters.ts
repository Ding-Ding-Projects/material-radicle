// Date ranges typed or picked, shared by the history and the changelog.
import { html } from '../words';
import { t } from '../i18n';
import { btn, textField } from '../c';

export interface Range { from: string; to: string }
/** Accepts 2026-12-23, 2026/12/3 or "3 December 2026". Returns YYYY-MM-DD, '' for empty, null if unreadable. */
export function parseDay(text: string): string | null {
  const s = text.trim();
  if (!s) return '';
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
  const named = !iso && /[A-Za-z]{3}/.test(s) && /\d{4}/.test(s) ? new Date(s) : null;
  const [y, m, d] = iso ? [+iso[1], +iso[2], +iso[3]] : named && !Number.isNaN(+named) ? [named.getFullYear(), named.getMonth() + 1, named.getDate()] : [0, 0, 0];
  const at = new Date(Date.UTC(y, m - 1, d));
  if (!y || at.getUTCMonth() !== m - 1 || at.getUTCDate() !== d) return null;
  return at.toISOString().slice(0, 10);
}

/** An unreadable end of the range does not filter; the person's text stays where it is. */
export function inRange(day: string, r: Range): boolean {
  const from = parseDay(r.from), to = parseDay(r.to);
  return (!from || day >= from) && (!to || day <= to);
}

export function rangeFields(r: Range, today: string, update: () => void) {
  const daysAgo = (n: number) => new Date(Date.parse(today) - n * 86_400_000).toISOString().slice(0, 10);
  const field = (key: 'from' | 'to') => html`<div class="date-field">
    ${textField(t(`date.${key}`), r[key], (v) => { r[key] = v; update(); }, { placeholder: 'YYYY-MM-DD' })}
    <input type="date" aria-label=${t(`date.pick.${key}`)} .value=${parseDay(r[key]) ?? ''} @change=${(e: Event) => { r[key] = (e.target as HTMLInputElement).value; update(); }}>
    <p class="regex-error" role="status">${parseDay(r[key]) === null ? t('date.bad') : ''}</p></div>`;
  const preset = (label: string, from: string) => btn(label, () => { r.from = from; r.to = from ? today : ''; update(); }, { kind: 'text' });
  return html`<div class="date-range">${field('from')}${field('to')}<div class="row">${preset(t('date.today'), today)}${preset(t('date.week'), daysAgo(6))}${preset(t('date.month'), daysAgo(29))}${preset(t('date.all'), '')}</div></div>`;
}
