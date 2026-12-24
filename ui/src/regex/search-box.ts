// The shared search box. Plain text by default; a Regex switch opens a builder with flags, common
// pieces, a test area and clear error text. Regular expressions run in a worker with a time limit.
//
// Use: const state = newSearch();
//      searchBox({ label, state, onChange: redraw })
//      const { items } = filterBy(state, list, (x) => x.name, redraw);
import { presetBar } from '../presets';
import { nothing, TemplateResult } from 'lit';
import { t } from '../i18n';
import { chip, btn, textField } from '../c';
import { FLAGS, patternError, cleanFlags, RegexAnswer } from './engine';
import { PIECES } from './pieces';
import { runWithLimit, WorkerFactory } from './runner';
import { html } from '../words';

export interface SearchState {
  text: string;
  regex: boolean;
  flags: string;
  builderOpen: boolean;
  sample: string;
  /** Error from the last run, for example a time limit. */
  runError?: string;
}
export const newSearch = (): SearchState => ({ text: '', regex: false, flags: 'i', builderOpen: false, sample: '' });

const answers = new Map<string, RegexAnswer | 'running'>();

function lookup(state: SearchState, texts: string[], onChange: () => void, factory?: WorkerFactory): RegexAnswer | undefined {
  const key = JSON.stringify([state.text, cleanFlags(state.flags), texts]);
  const found = answers.get(key);
  if (found && found !== 'running') return found;
  if (!found) {
    if (answers.size > 40) answers.clear();
    answers.set(key, 'running');
    void runWithLimit({ pattern: state.text, flags: state.flags, texts }, factory).then((a) => { answers.set(key, a); onChange(); });
  }
  return undefined;
}

export interface Filtered<T> { items: T[]; pending: boolean; error?: string }

/** Filters a list by the search. Plain text answers at once; a pattern answers after the worker does. */
export function filterBy<T>(state: SearchState, items: T[], textOf: (item: T) => string, onChange: () => void, factory?: WorkerFactory): Filtered<T> {
  if (!state.text) return { items, pending: false };
  if (!state.regex) {
    const q = state.text.toLowerCase();
    return { items: items.filter((i) => textOf(i).toLowerCase().includes(q)), pending: false };
  }
  const invalid = patternError(state.text, state.flags);
  if (invalid) return { items: [], pending: false, error: invalid };
  const a = lookup(state, items.map(textOf), onChange, factory);
  if (!a) return { items: [], pending: true };
  state.runError = a.error;
  return { items: a.error ? [] : items.filter((_, n) => a.matches[n]), pending: false, error: a.error };
}

function highlighted(text: string, ranges: [number, number][]): TemplateResult[] {
  const out: TemplateResult[] = [];
  let at = 0;
  for (const [from, to] of ranges) {
    if (from < at || to === from) continue;
    out.push(html`${text.slice(at, from)}<mark>${text.slice(from, to)}</mark>`);
    at = to;
  }
  out.push(html`${text.slice(at)}`);
  return out;
}

function testResult(state: SearchState, onChange: () => void): TemplateResult {
  if (!state.text || !state.sample || patternError(state.text, state.flags)) return html`<p class="help">${t('regex.test.hint')}</p>`;
  const a = lookup(state, [state.sample], onChange);
  if (!a) return html`<p class="help">${t('regex.running')}</p>`;
  const m = a.matches[0];
  if (a.error) return html`<p class="regex-error" role="alert">${t('regex.error')}: ${a.error}</p>`;
  if (!m) return html`<p class="help">${t('regex.test.none')}</p>`;
  return html`<p class="help">${t('regex.test.count')}: ${m.ranges.length}</p><pre class="regex-sample">${highlighted(state.sample, m.ranges)}</pre>`;
}

export function searchBox(opts: { label: string; state: SearchState; onChange: () => void; id?: string }): TemplateResult {
  const { state, label, onChange } = opts;
  const changed = () => { state.runError = undefined; onChange(); };
  const error = state.regex && state.text ? patternError(state.text, state.flags) ?? state.runError : undefined;
  return html`<div class="search-box">
    <div class="search-row">
      ${textField(label, state.text, (v) => { state.text = v; changed(); }, { type: 'search', id: opts.id })}
      ${chip(t('regex.switch'), state.regex, () => { state.regex = !state.regex; state.builderOpen = state.regex; changed(); })}
      ${state.regex ? btn(t('regex.builder'), () => { state.builderOpen = !state.builderOpen; onChange(); }, { kind: 'text', icon: 'build' }) : nothing}
    </div>
    <p class="regex-error" role="status">${error ? `${t('regex.error')}: ${error}` : ''}</p>
    ${state.regex && state.builderOpen ? html`<div class="regex-builder" role="group" aria-label=${t('regex.builder')}>
      <fieldset class="regex-flags"><legend>${t('regex.flags')}</legend>${FLAGS.map(([f, key]) => html`<label><input type="checkbox" .checked=${state.flags.includes(f)} @change=${(e: Event) => {
        state.flags = cleanFlags((e.target as HTMLInputElement).checked ? state.flags + f : state.flags.replace(f, ''));
        changed();
      }}> <code>${f}</code> ${t(key)}</label>`)}</fieldset>
      ${presetBar('pattern', () => ({ pattern: state.text }), (v) => { state.text = v.pattern; changed(); })}
      <details class="regex-insert"><summary>${t('regex.insert')}</summary><ul>${PIECES.map((p) => html`<li><button type="button" @click=${() => { state.text += p.insert; changed(); }}><code>${p.insert}</code><span>${t(p.key)}</span></button></li>`)}</ul></details>
      <label class="plain-field"><span>${t('regex.test.label')}</span><textarea rows="3" data-no-draft .value=${state.sample} @input=${(e: Event) => { state.sample = (e.target as HTMLTextAreaElement).value; onChange(); }}></textarea></label>
      ${testResult(state, onChange)}
      ${btn(t('regex.clear'), () => { state.text = ''; state.sample = ''; changed(); }, { kind: 'text' })}
    </div>` : nothing}
  </div>`;
}
