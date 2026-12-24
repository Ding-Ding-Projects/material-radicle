// A search box with a regular-expression builder beside it. Plain text matches anywhere; regex
// mode accepts a pattern, and the builder writes common patterns for people who do not know regex.
import { nothing } from 'lit';
import { textField, chip, btn, info } from '../c';
import { html } from '../words';

export interface SearchState { text: string; regex: boolean; caseSensitive: boolean; builderOpen: boolean }
export const newSearch = (): SearchState => ({ text: '', regex: false, caseSensitive: false, builderOpen: false });

export function matcher(s: SearchState): { test: (v: string) => boolean; error?: string } {
  if (!s.text) return { test: () => true };
  if (!s.regex) {
    const q = s.caseSensitive ? s.text : s.text.toLowerCase();
    return { test: (v) => (s.caseSensitive ? v : v.toLowerCase()).includes(q) };
  }
  try {
    const re = new RegExp(s.text, s.caseSensitive ? '' : 'i');
    return { test: (v) => re.test(v) };
  } catch (e) {
    return { test: () => false, error: e instanceof Error ? e.message : 'Invalid pattern' };
  }
}

const PIECES: [string, string][] = [
  ['Starts with', '^'], ['Ends with', '$'], ['Any character', '.'], ['Any digit', '\\d'], ['Word boundary', '\\b'],
  ['One or more', '+'], ['Zero or more', '*'], ['Either / or', '|'], ['Group', '()'], ['Letters a to z', '[a-z]'],
];

export function searchBox(label: string, s: SearchState, update: () => void) {
  const m = matcher(s);
  return html`<div class="search-row">
    ${textField(label, s.text, (v) => { s.text = v; update(); }, { type: 'search', supporting: m.error ? `Pattern error: ${m.error}` : s.regex ? 'Regular expression' : undefined })}
    ${chip('Regex', s.regex, () => { s.regex = !s.regex; update(); })}
    ${chip('Match case', s.caseSensitive, () => { s.caseSensitive = !s.caseSensitive; update(); })}
    ${btn('Regex builder', () => { s.builderOpen = !s.builderOpen; update(); }, { kind: 'text', icon: 'build' })}
    ${info('Plain text finds any match. Turn on Regex to use a regular expression, or open the builder to put one together from pieces.')}
  </div>
  ${s.builderOpen ? html`<div class="regex-builder" role="group" aria-label="Regex builder">
    ${PIECES.map(([l, p]) => btn(`${l}  ${p}`, () => { s.regex = true; s.text += p; update(); }, { kind: 'outlined' }))}
    ${btn('Clear', () => { s.text = ''; update(); }, { kind: 'text' })}
  </div>` : nothing}`;
}
