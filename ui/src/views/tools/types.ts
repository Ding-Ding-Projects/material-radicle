// Sample data on the left, ready types on the right, made again as you type.
import { TemplateResult, nothing } from 'lit';
import { html } from '../../words';
import { tp } from '../../i18n';
import { btn, select, toggle, textField } from '../../c';
import { redraw } from '../../load';
import { copy } from '../../ui';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { highlightLines } from '../../highlight';
import { LANGUAGES, SOURCE_LIMIT, TypesRequest, optionsFor, startingOptions } from '../../tools/types';
import { record } from '../../tools/record';
import { sha256, size } from '../../tools/bytes';
import { start, Running } from '../../tools/run';
import { area, drop, head, note, panel, saveBytes } from './parts';
import { say } from './messages';
import { jsonTabs } from './json';

export const SAMPLE = JSON.stringify({ name: 'Demo garden', open: true, opened: '2024-04-12', plots: [{ id: 1, crop: 'beans', size: 12.5, soil: 'loam' }, { id: 2, crop: 'peas', size: 8, soil: 'loam' }, { id: 3, crop: 'kale', size: 10, soil: 'clay', note: 'water twice' }], contact: { name: 'Robin', phone: null } }, null, 2);
const s: TypesRequest = { language: 'typescript', source: SAMPLE, from: 'json', name: 'Garden', enums: true, dates: true, optional: false, options: startingOptions('typescript') };

// `stale` marks code made from earlier choices: it stays on screen but cannot be copied or saved.
let result: { key: string; code?: string; lines?: string[]; error?: string; stale?: boolean } = { key: '' };
let running: Running<unknown> | undefined;
let timer: number | undefined;

/** Starts a fresh run when anything changed; the old one is stopped first. */
function ensure(): void {
  const key = JSON.stringify(s);
  if (key === result.key) return;
  result = { key, code: result.code, lines: result.lines, stale: true };
  clearTimeout(timer);
  running?.cancel();
  if (!s.source.trim()) { result = { key }; return; }
  timer = window.setTimeout(() => {
    const mine = start('makeTypes', [s]);
    running = mine;
    mine.done.then(
      async (code) => {
        const lines = await highlightLines(code as string, `x.${LANGUAGES.find((l) => l.id === s.language)!.ext}`);
        if (result.key === key) { result = { key, code: code as string, lines }; redraw(); }
      },
      (e) => { if (result.key === key) { result = { key, error: e instanceof Error ? e.message : String(e) }; redraw(); } });
  }, 250);
}

const set = (patch: Partial<TypesRequest>) => { Object.assign(s, patch); redraw(); };
export function useSource(source: string): void { s.source = source; s.from = 'json'; }

export function view(): TemplateResult {
  ensure();
  const lang = LANGUAGES.find((l) => l.id === s.language)!;
  const busy = !!s.source.trim() && result.code === undefined && !result.error;
  const opts = optionsFor(s.language);
  const saved = () => record.add({ tool: 'types', what: 'Types made', name: `${s.name || 'Root'}.${lang.ext}`, before: s.source.length, after: result.code!.length, kind: lang.name, sha: sha256(new TextEncoder().encode(result.code!)) });
  return html`${head(tp('Types and JSON', '類型同 JSON'), tp('Turn sample data into types for your language. Nothing leaves this device.', '用樣本資料整出你嗰隻語言嘅類型，乜都唔會離開呢部機。'))}
    ${jsonTabs('types')}
    <div class="t-two">
      ${panel(tp('Source', '來源'), html`<div class="t-pad t-stack">
        <div class="t-options">${select(tp('Written as', '寫法'), s.from, [['json', tp('JSON sample', 'JSON 樣本')], ['schema', 'JSON Schema']], (v) => set({ from: v as 'json' }))}${textField(tp('Name of the whole', '成個嘅名'), s.name, (v) => set({ name: v }))}</div>
        ${area(tp('Source', '來源'), s.source, (v) => set({ source: v }), { rows: 18, id: 'types-source' })}
        <p class="muted">${size(s.source.length)}. ${tp('Up to 2 MB. GraphQL and TypeScript sources are not read here.', '最多 2 MB。GraphQL 同 TypeScript 來源呢度讀唔到。')}</p>
        ${drop({ title: tp('Open a file', '開檔'), sub: '.json', button: tp('Choose', '揀檔'), accept: '.json,application/json', files: ([f]) => { if (f.size <= SOURCE_LIMIT) void f.text().then((x) => set({ source: x })); else result = { key: JSON.stringify(s), error: tp('The source is over the 2 MB limit.', '來源大過 2 MB。') }; redraw(); } })}</div>`,
        btn(tp('Add a sample', '加個樣本'), () => set({ source: SAMPLE, from: 'json' }), { kind: 'text', icon: 'add' }))}
      ${panel(lang.name, html`<div class="t-pad t-stack">
        ${result.error ? note('bad', say(result.error)) : busy ? html`<p class="muted" role="status" aria-busy="true">${tp('Reading. You can keep typing.', '讀緊，你可以繼續打。')}</p>` : result.code ? html`<pre class="t-pre tall" tabindex="0" aria-label=${tp('Types', '類型')}><code>${(result.lines ?? []).map((line) => html`<span class="t-line">${unsafeHTML(line || ' ')}</span>`)}</code></pre>` : html`<p class="muted">${tp('Put sample data on the left.', '喺左邊放啲樣本資料。')}</p>`}</div>`,
        html`${btn(tp('Copy', '複製'), () => { saved(); void copy(result.code!, 'Types'); }, { important: true, icon: 'content_copy', disabled: !result.code || !!result.error || result.stale })}${btn(tp('Save', '儲存'), () => { saved(); saveBytes(`${s.name || 'Root'}.${lang.ext}`, result.code!, 'text/plain'); }, { kind: 'text', icon: 'download', disabled: !result.code || !!result.error || result.stale })}`)}
    </div>
    <div class="t-three">
      ${panel(tp('Language', '語言'), html`<div class="t-pad">${select(tp('Language', '語言'), s.language, LANGUAGES.map((l) => [l.id, l.name]), (v) => set({ language: v, options: startingOptions(v) }))}<p class="muted">${LANGUAGES.length} ${tp('languages', '隻語言')}</p></div>`)}
      ${panel(tp('How to read it', '點樣讀'), html`<div class="t-pad">
        ${toggle(tp('Spot repeated words', '認出重複嘅字'), s.enums, (v) => set({ enums: v }), tp('loam, loam, clay becomes a list of allowed words.', 'loam、loam、clay 會變成一張准用字清單。'))}
        ${toggle(tp('Spot dates', '認出日期'), s.dates, (v) => set({ dates: v }))}
        ${toggle(tp('Every field may be missing', '每一欄都可以冇'), s.optional, (v) => set({ optional: v }))}</div>`)}
      ${panel(tp(`How to write ${lang.name}`, `點樣寫 ${lang.name}`), html`<div class="t-pad t-scroll">${!opts.length ? html`<p class="muted">${tp('This language has no extra choices.', '呢隻語言冇其他選項。')}</p>` : opts.map((o) => {
        const value = s.options[o.name] ?? o.fallback;
        const put = (v: string | boolean) => set({ options: { ...s.options, [o.name]: v } });
        return o.kind === 'boolean' ? toggle(o.about, value === true, put) : o.kind === 'choice' ? select(o.about, String(value), o.choices.map((c) => [c, c]), put) : textField(o.about, String(value), put);
      })}</div>`)}
    </div>${nothing}`;
}
