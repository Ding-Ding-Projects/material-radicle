// One JSON document as a tree, as text or as a table, plus checking it against a shape.
import { TemplateResult, nothing } from 'lit';
import { html } from '../../words';
import { tp } from '../../i18n';
import { btn, icon, iconBtn, select, textField, toggle } from '../../c';
import { redraw } from '../../load';
import { copy, superConfirm } from '../../ui';
import { go } from '../../router';
import { newSearch, searchBox, filterBy } from '../../regex/search-box';
import { size } from '../../tools/bytes';
import { DOC_LIMIT, Json, Path, Problem, ValueKind, addTo, check, dropEmpty, getAt, inferSchema, kindOf, move, parseJson, pathText, pointerText, query, remove, rename, setValue, sortNames, stats, turnInto, walk } from '../../tools/json/doc';
import { area, drop, head, note, panel, saveBytes, seg, tabs } from './parts';
import { say } from './messages';

const START: Json = { name: 'Demo garden', open: true, plots: [{ id: 1, crop: 'beans', size: 12.5 }, { id: 2, crop: 'peas', size: 8 }, { id: 3, crop: 'kale', size: 10, note: 'water twice' }], contact: { name: 'Robin', phone: null } };

interface Step { doc: Json; label: string }
const state = { steps: [{ doc: START, label: 'Opened' }] as Step[], at: 0, saved: START as Json, name: 'garden.json', text: null as string | null, mode: 'tree' as 'tree' | 'text' | 'both' | 'table', sel: [] as Path, closed: new Set<string>(), path: '', schema: '' };
const search = newSearch();
export const doc = (): Json => state.steps[state.at].doc;

export function push(next: Json, label: string, text: string | null = null): void {
  if (next === doc()) return;
  // Every step is a whole copy of the document, so a large one keeps fewer of them.
  const keep = Math.max(5, Math.min(200, Math.floor(40_000_000 / JSON.stringify(next).length)));
  state.steps = [...state.steps.slice(0, state.at + 1), { doc: next, label }].slice(-keep);
  state.at = state.steps.length - 1;
  state.text = text;
  redraw();
}
const jump = (at: number) => { state.at = Math.max(0, Math.min(state.steps.length - 1, at)); state.text = null; redraw(); };
export function open(name: string, value: Json): void { Object.assign(state, { steps: [{ doc: value, label: 'Opened' }], at: 0, saved: value, name, text: null, sel: [], path: '' }); state.closed.clear(); redraw(); }
let openError = '';
let fixedNote = '';
/** Bytes that are not UTF-8 are refused: reading them loosely would change them on the next save. */
export async function readDoc(f: File): Promise<ReturnType<typeof parseJson>> {
  if (f.size > DOC_LIMIT) return { error: 'The document is over the 5 MB limit.', line: 1, col: 1 };
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer()); }
  catch { return { error: 'This file is not UTF-8 or UTF-16 text.', line: 1, col: 1 }; }
  return parseJson(text, true);
}
async function openFile(f: File): Promise<void> {
  openError = ''; fixedNote = '';
  if (doc() !== state.saved && !(await superConfirm(tp('the unsaved changes', '未儲嘅改動'), 'discard', tp('Discard', '唔要')))) return;
  const r = await readDoc(f);
  if ('error' in r) openError = `${f.name}: ${tp('line', '第')} ${r.line}, ${tp('column', '欄')} ${r.col}: ${say(r.error)}`;
  else { open(f.name, r.value); if (r.fixed.length) fixedNote = tp(`This file had ${r.fixed.join(' and ')}, which JSON does not allow. They were read past; saving writes clean JSON.`, '個檔有註解或者多餘逗號，JSON 唔准。已經跳過，儲存時會寫返乾淨嘅 JSON。'); }
  redraw();
}
const save = () => { saveBytes(state.name, JSON.stringify(doc(), null, 2) + '\n', 'application/json'); state.saved = doc(); redraw(); };

export function jsonTabs(current: string): TemplateResult {
  return tabs(tp('Types and JSON sections', '類型同 JSON 分頁'), current, [['types', '#/tools/types', tp('Make types', '整類型')], ['editor', '#/tools/json', tp('Editor', '編輯器')], ['check', '#/tools/json/check', tp('Check and tidy', '查同執')]]);
}

const KINDS = (): [string, string][] => [['text', tp('Text', '文字')], ['number', tp('Number', '數字')], ['boolean', tp('Yes or no', '是非')], ['null', tp('Nothing (null)', '空值（null）')], ['list', tp('List', '清單')], ['group', tp('Group', '群組')]];
const short = (v: Json) => Array.isArray(v) ? `[${v.length}]` : v && typeof v === 'object' ? `{${Object.keys(v).length}}` : JSON.stringify(v);
const select_ = (p: Path) => { state.sel = p; redraw(); };
const fold = (key: string) => { if (!state.closed.delete(key)) state.closed.add(key); redraw(); };
const ROW_CAP = 1000;

function tree(): TemplateResult {
  const all = walk(doc());
  const hit = search.text ? filterBy(search, all, (r) => `${String(r.path.at(-1) ?? '')} ${r.value && typeof r.value === 'object' ? '' : String(r.value)}`, redraw) : null;
  const rows = hit ? hit.items : all.filter((r) => r.path.every((_, i) => !state.closed.has(pathText(r.path.slice(0, i)))));
  const selected = pathText(state.sel);
  const found = new Set((query(doc(), state.path) ?? []).map((r) => pathText(r.path)));
  const keys = (e: KeyboardEvent) => {
    const i = rows.findIndex((r) => pathText(r.path) === selected);
    const go = (n: number) => { const r = rows[Math.max(0, Math.min(rows.length - 1, n))]; if (r) select_(r.path); };
    if (e.key === 'ArrowDown') go(i + 1); else if (e.key === 'ArrowUp') go(i - 1); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(rows.length - 1);
    else if (e.key === 'ArrowLeft') { if (!state.closed.has(selected) && typeof rows[i]?.value === 'object' && rows[i].value !== null) fold(selected); else select_(state.sel.slice(0, -1)); }
    else if (e.key === 'ArrowRight') { if (state.closed.has(selected)) fold(selected); else go(i + 1); }
    else return;
    e.preventDefault();
  };
  return panel(tp('Tree', '樹狀'), html`<div class="t-tree" role="tree" aria-label=${state.name} tabindex="0" @keydown=${keys}>
    ${rows.slice(0, ROW_CAP).map((r) => { const key = pathText(r.path), box = r.value !== null && typeof r.value === 'object'; return html`<div class="t-node ${key === selected ? 'on' : ''} ${found.has(key) ? 'found' : ''}" role="treeitem" aria-level=${r.path.length + 1} aria-selected=${String(key === selected)} aria-expanded=${box ? String(!state.closed.has(key)) : nothing} style="padding-left:${hit ? 8 : 8 + Math.min(r.path.length, 12) * 16}px">
      ${box && !hit ? html`<button type="button" class="fold" tabindex="-1" aria-label=${state.closed.has(key) ? tp('Open', '打開') : tp('Close', '收埋')} @click=${() => fold(key)}>${state.closed.has(key) ? '▸' : '▾'}</button>` : html`<span class="fold"></span>`}
      <button type="button" class="name" tabindex="-1" @click=${() => select_(r.path)}><strong>${r.path.length ? String(r.path.at(-1)) : tp('All', '全部')}</strong><span class="v ${kindOf(r.value)}">${short(r.value)}</span>${hit ? html`<small class="muted">${key}</small>` : nothing}</button></div>`; })}
    ${!rows.length ? html`<p class="t-pad">${hit?.pending ? tp('Searching', '搵緊') : tp('Nothing has that name or value.', '冇名或者值啱。')}</p>` : nothing}
    ${rows.length > ROW_CAP ? html`<p class="t-pad muted">${tp(`Showing the first ${ROW_CAP} of ${rows.length} rows. Close groups or search to narrow it.`, `淨係出頭 ${ROW_CAP} 行，共 ${rows.length} 行。收埋啲群組或者搜尋啦。`)}</p>` : nothing}</div>`,
    html`<span class="muted">${hit ? `${rows.length} ${tp('found', '個')}` : `${all.length - 1} ${tp('values', '個值')}`}</span>`);
}

function fields(): TemplateResult {
  const value = getAt(doc(), state.sel);
  if (value === undefined) { state.sel = []; return fields(); }
  const sel = state.sel, key = sel.at(-1), inList = typeof key === 'number', top = !sel.length;
  const kind = kindOf(value), name = pathText(sel);
  const commit = (e: Event) => (e.target as HTMLInputElement).value;
  return panel(name, html`<div class="t-pad t-stack">
    ${!top && !inList ? html`<label class="plain-field"><span>${tp('Name', '名')}</span><input .value=${String(key)} data-no-draft @change=${(e: Event) => { const n = commit(e), next = rename(doc(), sel, n); if (next !== doc()) { state.sel = [...sel.slice(0, -1), n]; push(next, `Renamed ${name}`); } else redraw(); }}></label>` : nothing}
    ${select(tp('Kind', '種類'), kind, KINDS(), (k) => push(setValue(doc(), sel, turnInto(value, k as ValueKind)), `Changed kind of ${name}`))}
    ${kind === 'text' ? html`<label class="plain-field"><span>${tp('Value', '值')}</span><input .value=${String(value)} data-no-draft @change=${(e: Event) => push(setValue(doc(), sel, commit(e)), `Changed ${name}`)}></label>` : nothing}
    ${kind === 'number' ? html`<label class="plain-field"><span>${tp('Value', '值')}</span><input inputmode="decimal" .value=${String(value)} data-no-draft @change=${(e: Event) => { const n = Number(commit(e)); if (commit(e).trim() && Number.isFinite(n)) { openError = ''; push(setValue(doc(), sel, n), `Changed ${name}`); } else { openError = tp('That is not a number. The old value stays.', '嗰個唔係數字，保留舊值。'); redraw(); } }}></label>` : nothing}
    ${kind === 'boolean' ? toggle(tp('Yes', '係'), value === true, (v) => push(setValue(doc(), sel, v), `Changed ${name}`)) : nothing}
    <div class="row">${kind === 'list' || kind === 'group' ? btn(tp('Add', '加'), () => { const r = addTo(doc(), sel); state.sel = r.path; state.closed.delete(name); push(r.doc, `Added to ${name}`); }, { kind: 'outlined', icon: 'add' }) : nothing}
      ${iconBtn('content_copy', tp('Make a second one', '整多個'), () => { const r = addTo(doc(), sel.slice(0, -1), structuredClone(value)); state.sel = r.path; push(r.doc, `Copied ${name}`); }, top)}
      ${iconBtn('arrow_upward', tp('Move up', '向上移'), () => { const r = move(doc(), sel, -1); state.sel = r.path; push(r.doc, `Moved ${name}`); }, top)}
      ${iconBtn('arrow_downward', tp('Move down', '向下移'), () => { const r = move(doc(), sel, 1); state.sel = r.path; push(r.doc, `Moved ${name}`); }, top)}
      ${iconBtn('delete', tp('Delete', '刪除'), () => { state.sel = sel.slice(0, -1); push(remove(doc(), sel), `Deleted ${name}`); }, top)}</div>
    <div class="row">${btn(tp('Copy path', '複製路徑'), () => void copy(name, 'Path'), { kind: 'text' })}${btn(tp('Copy as pointer', '複製做 pointer'), () => void copy(pointerText(sel), 'Pointer'), { kind: 'text', disabled: top })}</div></div>`);
}

function textPanel(): TemplateResult {
  const text = state.text ?? JSON.stringify(doc(), null, 2);
  const parsed = parseJson(text);
  return panel(tp('Text', '文字'), html`<div class="t-pad t-stack">${area(tp('JSON text', 'JSON 文字'), text, (v) => { state.text = v; const r = parseJson(v); if ('value' in r) push(r.value, 'Changed the text', v); else redraw(); }, { rows: 20, id: 'json-text' })}
    ${'error' in parsed ? note('bad', tp(`Line ${parsed.line}, column ${parsed.col}: ${parsed.error} The tree keeps the last good version.`, `第 ${parsed.line} 行第 ${parsed.col} 欄：${say(parsed.error)} 樹狀圖保留上一個好嘅版本。`)) : nothing}</div>`);
}

function table(): TemplateResult {
  let path = state.sel;
  const isTable = (v: Json | undefined) => Array.isArray(v) && v.length > 0 && v.every((x) => x !== null && typeof x === 'object' && !Array.isArray(x));
  if (!isTable(getAt(doc(), path))) path = walk(doc()).find((r) => isTable(r.value))?.path ?? [];
  const value = getAt(doc(), path);
  if (!isTable(value)) return panel(tp('Table', '表格'), html`<p class="t-pad">${tp('A table needs a list of groups. This document has none.', '表格要一個群組清單，呢份文件冇。')}</p>`);
  const list = value as Record<string, Json>[];
  const names = [...new Set(list.flatMap((r) => Object.keys(r)))].slice(0, 20);
  return panel(pathText(path), html`<div class="table-wrap"><table class="data-table"><thead><tr>${names.map((n) => html`<th>${n}</th>`)}</tr></thead><tbody>${list.slice(0, 500).map((row, i) => html`<tr>${names.map((n) => html`<td><button type="button" class="cell" @click=${() => { if (n in row) select_([...path, i, n]); else select_([...path, i]); }}>${n in row ? short(row[n]) : ''}</button></td>`)}</tr>`)}</tbody></table></div>
    ${list.length > 500 ? html`<p class="t-pad muted">${tp(`First 500 of ${list.length} rows.`, `頭 500 行，共 ${list.length} 行。`)}</p>` : nothing}`);
}

function editor(): TemplateResult {
  const got = state.path ? query(doc(), state.path) : [];
  const mode = state.mode;
  return html`<div class="row t-bar">
      ${seg(tp('View', '顯示'), mode, [['tree', tp('Tree', '樹狀')], ['text', tp('Text', '文字')], ['both', tp('Both', '兩樣')], ['table', tp('Table', '表格')]], (v) => { state.mode = v as 'tree'; redraw(); })}
      ${iconBtn('undo', tp('Undo', '復原'), () => jump(state.at - 1), !state.at)}${iconBtn('redo', tp('Redo', '重做'), () => jump(state.at + 1), state.at === state.steps.length - 1)}
      <span class="t-grow"></span>
      ${btn(tp('Make types', '整類型'), () => { void import('./types').then((m) => { m.useSource(JSON.stringify(doc(), null, 2)); go('#/tools/types'); }); }, { kind: 'text', icon: 'data_object' })}
      ${btn(tp('Save', '儲存'), save, { icon: 'save' })}</div>
    <div class="t-two">
      ${searchBox({ label: tp('Find names and values', '搵名同值'), state: search, onChange: redraw, id: 'json-find' })}
      <label class="plain-field"><span>${tp('JSON path', 'JSON 路徑')}</span><input class="mono" placeholder="$..crop" .value=${state.path} data-no-draft @input=${(e: Event) => { state.path = (e.target as HTMLInputElement).value; redraw(); }}><small role="status">${!state.path ? tp('Such as $.plots[*].size', '例如 $.plots[*].size') : got === null ? tp('Not a path', '唔係路徑') : `${got.length} ${tp('found, marked in the tree', '個，喺樹狀圖標咗')}`}</small></label>
    </div>
    <div class="t-split">
      <div class="${mode === 'both' ? 't-two' : 't-col'}">${mode === 'tree' || mode === 'both' ? tree() : nothing}${mode === 'text' || mode === 'both' ? textPanel() : nothing}${mode === 'table' ? table() : nothing}</div>
      <div class="t-col">${fields()}
        ${panel(tp('Changes', '改動'), html`<ol class="t-steps">${state.steps.map((step, i) => html`<li><button type="button" class=${i === state.at ? 'on' : ''} aria-current=${i === state.at ? 'step' : 'false'} @click=${() => jump(i)}>${say(step.label)}</button></li>`).reverse()}</ol>`, html`<span class="muted">${doc() === state.saved ? tp('Saved', '儲咗') : tp('Not saved', '未儲')}</span>`)}
      </div>
    </div>`;
}

let problemAt: Path | null = null;
function checkPage(): TemplateResult {
  const text = state.text ?? JSON.stringify(doc(), null, 2);
  const parsed = parseJson(text);
  const broken = 'error' in parsed;
  let problems: Problem[] = [], schemaError = '';
  if (!broken && state.schema.trim()) {
    try { const sc = parseJson(state.schema, true); if ('error' in sc) throw new Error(`${tp('line', '第')} ${sc.line}: ${say(sc.error)}`); problems = check(doc(), sc.value); }
    catch (e) { schemaError = e instanceof Error ? e.message : String(e); }
  }
  const s = stats(doc());
  const act = (label: string, f: (x: Json) => Json) => btn(label, () => push(f(doc()), label), { kind: 'text', disabled: broken });
  return html`<div class="t-split">
    <div class="t-col">
      ${panel(state.name, html`<div class="t-pad t-stack">${area(tp('Document', '文件'), text, (v) => { state.text = v; const r = parseJson(v); if ('value' in r) push(r.value, 'Changed the text', v); else redraw(); }, { rows: 18, id: 'check-text' })}
        <div class="row">${btn(tp('Tidy up', '執靚佢'), () => { state.text = null; redraw(); }, { kind: 'outlined', icon: 'format_align_left', disabled: broken })}
          ${btn(tp('Put on one line', '縮做一行'), () => { state.text = JSON.stringify(doc()); redraw(); }, { kind: 'text', disabled: broken })}
          ${act(tp('Sort names', '名按次序排'), sortNames)}${act(tp('Remove empty values', '清走空值'), dropEmpty)}</div></div>`,
        html`${btn(tp('Undo', '復原'), () => jump(state.at - 1), { kind: 'text', icon: 'undo', disabled: !state.at })}${btn(tp('Save', '儲存'), save, { important: true, icon: 'save', disabled: broken })}`)}
    </div>
    <div class="t-col">
      ${panel(tp('Shape', '形狀'), html`<div class="t-pad t-stack">
        ${broken ? note('bad', `${tp('Line', '行')} ${(parsed as { line: number }).line}, ${tp('column', '欄')} ${(parsed as { col: number }).col}: ${say((parsed as { error: string }).error)}`)
          : schemaError ? note('bad', tp(`The schema cannot be used: ${say(schemaError)} The document was not checked.`, `呢個 schema 用唔到：${say(schemaError)} 份文件冇查過。`))
          : !state.schema.trim() ? html`<p class="muted">${tp('A shape (JSON Schema) says which fields must be there and what kind they are.', '形狀（JSON Schema）講明要有邊啲欄、每欄係乜。')}</p>`
          : problems.length ? note('warn', `${problems.length} ${problems.length === 1 ? tp('problem', '個問題') : tp('problems', '個問題')}`) : note('ok', tp('Everything keeps to the shape.', '全部啱晒形狀。'))}
        ${problems.length ? html`<ul class="t-list">${problems.map((p) => html`<li><button type="button" aria-pressed=${String(problemAt !== null && pathText(problemAt) === pathText(p.path))} @click=${() => { problemAt = p.path; state.sel = p.path; redraw(); }}><span class="t-grow"><strong>${say(p.text)}</strong><span class="muted">${pathText(p.path)} ${getAt(doc(), p.path) !== undefined ? short(getAt(doc(), p.path)!).slice(0, 40) : ''}</span></span></button></li>`)}</ul>` : nothing}
        ${area(tp('Schema', 'Schema'), state.schema, (v) => { state.schema = v; redraw(); }, { rows: 8, id: 'check-schema' })}
        <div class="row">${btn(tp('Lock the shape it has now', '鎖住而家嘅形狀'), () => { state.schema = JSON.stringify(inferSchema(doc()), null, 2); redraw(); }, { kind: 'outlined', icon: 'lock', disabled: broken })}${btn(tp('Save the schema', '儲存 schema'), () => saveBytes(state.name.replace(/\.json$/i, '') + '.schema.json', state.schema, 'application/json'), { kind: 'text', disabled: !state.schema })}</div></div>`)}
      ${broken ? nothing : panel(tp('What is in it', '入面有乜'), html`<dl class="t-facts t-pad"><dt>${tp('Size', '大小')}</dt><dd>${size(new TextEncoder().encode(text).length)}, ${text.split('\n').length} ${tp('lines', '行')}</dd><dt>${tp('Fields', '欄')}</dt><dd>${s.fields}</dd><dt>${tp('Deepest', '最深')}</dt><dd>${s.deep}</dd><dt>${tp('Longest list', '最長清單')}</dt><dd>${s.longest}</dd><dt>${tp('Empty values', '空值')}</dt><dd>${s.empty}</dd></dl>`)}
    </div>
  </div>`;
}

export function view(params: string[]): TemplateResult {
  const checking = params[0] === 'check';
  return html`${head(tp('Types and JSON', '類型同 JSON'), `${state.name}, ${tp('on this device.', '喺呢部機。')}`)}${jsonTabs(checking ? 'check' : 'editor')}
    ${openError ? note('bad', openError) : nothing}${fixedNote ? note('plain', fixedNote) : nothing}
    ${checking ? checkPage() : editor()}
    ${drop({ title: tp('Open another file', '開第二個檔'), sub: tp('JSON up to 5 MB. It replaces this document and its changes.', 'JSON，最多 5 MB。會換走而家呢份同啲改動。'), button: tp('Choose', '揀檔'), accept: '.json,application/json', files: ([f]) => void openFile(f) })}`;
}
