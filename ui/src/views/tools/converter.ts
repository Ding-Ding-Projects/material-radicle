// The converter: a queue of files, the list of formats, and whole-page work on a PDF.
import { TemplateResult, nothing } from 'lit';
import { html } from '../../words';
import { tp } from '../../i18n';
import { btn, icon, iconBtn, select, textField } from '../../c';
import { redraw } from '../../load';
import { go } from '../../router';
import { newSearch, searchBox, filterBy } from '../../regex/search-box';
import { FORMATS, Kind, TARGETS, byId, detect, freeName } from '../../tools/convert/catalog';
import { convertMedia, isMedia } from '../../tools/convert/media';
import type { Converted } from '../../tools/convert/convert';
import { PageRef, PdfState, splitRefs } from '../../tools/convert/pdf';
import { sha256, size } from '../../tools/bytes';
import { record } from '../../tools/record';
import { start, Running, Cancelled } from '../../tools/run';
import { drop, head, note, panel, saveBytes, seg, tabs } from './parts';
import { named, say } from './messages';

export const FILE_LIMIT = 200_000_000;
type State = 'ready' | 'pick' | 'working' | 'done' | 'failed';
interface Item { id: number; name: string; size: number; from: string; misnamed: boolean; to: string; state: State; file?: File; out?: Converted; error?: string }

let items: Item[] = [];
let picked = 0, next = 1, busy = false, stopping = false;
let current: Running<unknown> | undefined;
const taken = new Set<string>();
const find = newSearch(), kindSearch = newSearch();

const tone: Record<State, () => string> = {
  ready: () => tp('Ready', '準備好'), pick: () => tp('Pick a format', '揀個格式'), working: () => tp('Working', '做緊'), done: () => tp('Done, checked', '做好，核對咗'), failed: () => tp('Failed', '失敗'),
};
const kinds = (): [Kind, string, string][] => [
  ['documents', 'description', tp('Documents and PDF', '文件同 PDF')], ['images', 'image', tp('Images', '圖片')], ['audio', 'music_note', tp('Audio', '聲音')],
  ['video', 'movie', tp('Video', '影片')], ['archives', 'folder_zip', tp('Archives', '壓縮檔')], ['data', 'table', tp('Tables and data', '表格同資料')],
  ['code', 'code', tp('Code and text', '程式碼同文字')], ['binary', 'memory', tp('Binary encodings', '二進制編碼')]];
const why = (missing: string) => tp(`Needs ${missing}, which is not in the app`, `要 ${named(missing)}，程式冇帶`);

/** A first choice that is a real conversion, not the Base64 every file offers. */
const firstTarget = (from: string) => { const f = byId(from); return f.to.find((x) => x !== 'base64' && x !== from) ?? (f.kind === 'binary' ? f.to[0] : ''); };

export async function add(files: File[]): Promise<void> {
  for (const f of files) {
    const item: Item = { id: next++, name: f.name, size: f.size, from: 'binary', misnamed: false, to: '', state: 'pick' };
    items.push(item);
    if (!picked) picked = item.id;
    if (f.size > FILE_LIMIT) { item.state = 'failed'; item.error = tp('Over the 200 MB limit. Nothing was read.', '大過 200 MB 上限，一啲都冇讀。'); continue; }
    try {
      // Only the start is read now: a long queue must not hold every file in memory.
      const first = new Uint8Array(await f.slice(0, 4096).arrayBuffer());
      item.file = f;
      const found = detect(first, f.name);
      Object.assign(item, { from: found.id, misnamed: found.misnamed });
      item.to = firstTarget(item.from);
      item.state = item.to ? 'ready' : 'pick';
    } catch { item.state = 'failed'; item.error = tp('The file could not be read.', '讀唔到個檔。'); }
  }
  redraw();
}

/** One file at a time, so memory holds one conversion's working copies only. The queue is read again
 *  each time, so a file added now is converted and a file taken out is not. */
export async function convertAll(): Promise<void> {
  if (busy) return;
  busy = true; stopping = false;
  for (let item: Item | undefined; !stopping && (item = items.find((i) => i.state === 'ready' && i.file));) {
    item.state = 'working'; redraw();
    try {
      const bytes = new Uint8Array(await item.file!.arrayBuffer());
      if (stopping) throw new Cancelled('Stopped.');
      let out: Converted & { sha?: string };
      if (isMedia(item.from, item.to)) out = await convertMedia(bytes, item.name, item.from, item.to);
      else {
        current = start('convert', [bytes, item.name, item.from, item.to]);
        out = (await current.done) as Converted & { sha: string };
      }
      // Pictures and sound run on the page and cannot be stopped part way, so their result is dropped.
      if (stopping) throw new Cancelled('Stopped.');
      out.name = freeName(out.name, taken);
      Object.assign(item, { out, state: 'done' });
      record.add({ tool: 'converter', what: `Converted to ${TARGETS[item.to].name}`, name: out.name, before: item.size, after: out.bytes.length, kind: item.from, sha: out.sha ?? sha256(out.bytes) });
    } catch (e) {
      // A cancelled file starts over: half a result is never kept.
      if (e instanceof Cancelled) item.state = 'ready';
      else { item.state = 'failed'; item.error = e instanceof Error ? e.message : String(e); }
    }
    current = undefined;
    redraw();
  }
  busy = false; redraw();
}
const cancel = () => { stopping = true; current?.cancel(); };

/** What the source kind loses on the way, on top of what the chosen format drops. */
const SOURCE_LOST: Record<string, [string, string]> = {
  gif: ['Every frame after the first', '第一格之後嘅畫面'],
  xml: ['Comments, and the order of mixed text and tags', '註解，同埋文字同標籤混埋嘅次序'],
};
function lost(from: string, target?: [string, string]): string {
  const parts = [SOURCE_LOST[from], target].filter(Boolean) as [string, string][];
  return parts.length ? parts.map((x) => tp(...x)).join(tp('; ', '；')) : tp('Nothing.', '冇。');
}

function targets(item: Item): TemplateResult {
  const format = byId(item.from);
  const list = format.to.map((id) => TARGETS[id]);
  const { items: shown } = filterBy(find, list, (x) => `${x.name} ${x.en} ${x.yue}`, redraw);
  const target = TARGETS[item.to];
  return panel(item.name, html`<div class="t-pad t-stack">
    <p class="muted">${named(format.name)}, ${size(item.size)}</p>
    ${item.misnamed ? note('warn', tp(`The name says something else. The content is ${format.name}.`, `個名講大話，內容其實係 ${named(format.name)}。`)) : nothing}
    ${format.missing ? note('warn', why(format.missing)) : !item.file ? note('bad', say(item.error ?? '')) : html`
      ${searchBox({ label: tp('Find a format', '搵格式'), state: find, onChange: redraw, id: 'convert-find' })}
      <div class="t-choices" role="radiogroup" aria-label=${tp('Convert to', '轉做')}>${shown.map((x) => html`<button type="button" role="radio" aria-checked=${String(item.to === x.id)} ?disabled=${busy} @click=${() => { item.to = x.id; item.state = 'ready'; item.out = undefined; item.error = undefined; redraw(); }}><strong>${named(x.name)}</strong><span class="muted">${tp(x.en, x.yue)}</span></button>`)}</div>
      ${!shown.length ? html`<p class="muted">${tp('No format here has that name.', '冇格式叫呢個名。')}</p>` : nothing}
      <div><h3>${tp('What is lost', '會冇咗乜')}</h3><p class="muted">${!target ? tp('Pick a format first.', '揀個格式先。') : lost(item.from, target.lost)}</p></div>`}
  </div>`);
}

function queue(): TemplateResult {
  const ready = items.filter((i) => i.state === 'ready').length, done = items.filter((i) => i.state === 'done').length, failed = items.filter((i) => i.state === 'failed').length;
  const item = items.find((i) => i.id === picked) ?? items[0];
  const choose = drop({ title: tp('Drop files here', '拖啲檔案落嚟'), sub: tp('Any number of files, up to 200 MB each. Each file is looked at first, so a wrong name does not matter.', '幾多個都得，每個最多 200 MB。每個都會先睇清楚，改錯名都唔緊要。'), button: tp('Choose files', '揀檔案'), multiple: true, files: (f) => void add(f) });
  if (!items.length) return html`${choose}${panel(tp('What works on this device', '呢部機做到啲乜'), html`<ul class="t-list">${kinds().map(([k, ic, name]) => html`<li><div>${icon(ic)}<span class="t-grow"><strong>${name}</strong><span class="muted">${FORMATS.filter((f) => f.kind === k && f.to.length).map((f) => named(f.name)).join(', ')}</span></span></div></li>`)}</ul>`, btn(tp('See every format', '睇晒所有格式'), () => go('#/tools/converter/formats'), { kind: 'text' }))}`;
  return html`${choose}<div class="t-split">
    <div class="t-col">
      ${panel(tp('Files', '檔案'), html`<p class="t-pad muted" role="status">${tp(`${ready} ready, ${done} done, ${failed} failed, ${items.length} in all`, `${ready} 個準備好，${done} 個做好，${failed} 個失敗，共 ${items.length} 個`)}</p>
        <ul class="t-list">${items.map((i) => html`<li class=${i === item ? 'on' : ''}><button type="button" aria-pressed=${String(i === item)} @click=${() => { picked = i.id; redraw(); }}>${icon(kinds().find(([k]) => k === byId(i.from).kind)![1])}<span class="t-grow"><strong>${i.out?.name ?? i.name}</strong><span class="muted">${named(byId(i.from).name)}${i.to ? ` → ${named(TARGETS[i.to].name)}` : ''}, ${size(i.out ? i.out.bytes.length : i.size)}</span>${i.error ? html`<span class="t-err">${say(i.error)}</span>` : nothing}</span><span class="t-badge ${i.state}">${byId(i.from).missing ? tp('Cannot convert', '轉唔到') : tone[i.state]()}</span></button>
          ${i.out ? iconBtn('download', tp(`Save ${i.out.name}`, `儲存 ${i.out.name}`), () => saveBytes(i.out!.name, i.out!.bytes)) : nothing}${iconBtn('close', tp(`Take ${i.name} out`, `攞走 ${i.name}`), () => { items = items.filter((x) => x !== i); redraw(); }, i.state === 'working')}</li>`)}</ul>`,
        btn(tp('Take all out', '清晒'), () => { cancel(); items = []; picked = 0; taken.clear(); redraw(); }, { kind: 'text' }))}
      <div class="row">${busy ? btn(tp('Cancel', '取消'), cancel, { kind: 'outlined' }) : btn(ready ? tp(`Convert ${ready} ${ready === 1 ? 'file' : 'files'}`, `轉 ${ready} 個檔`) : tp('Convert', '轉換'), () => void convertAll(), { icon: 'sync_alt', disabled: !ready, important: true })}
        ${done > 1 ? btn(tp('Save all results', '儲存晒結果'), () => items.forEach((i) => i.out && saveBytes(i.out.name, i.out.bytes)), { kind: 'tonal', icon: 'download' }) : nothing}
        <span class="muted">${tp('Results are saved to your downloads. Originals stay as they are.', '結果存去下載資料夾，原檔唔郁。')}</span></div>
    </div>
    ${item ? targets(item) : nothing}
  </div>`;
}

let kind: Kind = 'images', only = 'all';
function formats(): TemplateResult {
  const inKind = FORMATS.filter((f) => f.kind === kind && f.id !== 'binary').filter((f) => only === 'all' || (only === 'yes') === !!f.to.length);
  const { items: rows } = filterBy(kindSearch, inKind, (f) => `${f.name} ${f.reads} ${f.to.map((x) => TARGETS[x].name).join(' ')} ${f.missing ?? ''}`, redraw);
  return html`<div class="t-split rev">
    ${panel(tp('Kinds', '類別'), html`<ul class="t-list">${kinds().map(([k, ic, name]) => { const all = FORMATS.filter((f) => f.kind === k && f.id !== 'binary'); return html`<li class=${k === kind ? 'on' : ''}><button type="button" aria-pressed=${String(k === kind)} @click=${() => { kind = k; redraw(); }}>${icon(ic)}<span class="t-grow"><strong>${name}</strong><span class="muted">${tp(`${all.filter((f) => f.to.length).length} of ${all.length} work`, `${all.length} 樣入面 ${all.filter((f) => f.to.length).length} 樣做到`)}</span></span></button></li>`; })}</ul>`)}
    <div class="t-col">
      ${panel(kinds().find(([k]) => k === kind)![2], html`<div class="t-pad t-stack">${searchBox({ label: tp('Find in this kind', '喺呢類搵'), state: kindSearch, onChange: redraw, id: 'formats-find' })}${seg(tp('Show', '顯示'), only, [['all', tp('All', '全部')], ['yes', tp('Works', '做到')], ['no', tp('Does not work', '做唔到')]], (v) => { only = v; redraw(); })}</div>
        <ul class="t-list">${rows.map((f) => html`<li><div>${icon(f.to.length ? 'check_circle' : 'block')}<span class="t-grow"><strong>${named(f.name)}</strong> <code>${f.reads}</code><span class="muted">${f.to.length ? tp(`to ${f.to.map((x) => TARGETS[x].name).join(', ')}`, `轉做 ${f.to.map((x) => named(TARGETS[x].name)).join('、')}`) : why(f.missing!)}</span></span></div></li>`)}</ul>
        ${!rows.length ? html`<p class="t-pad">${tp('Nothing here matches.', '冇嘢啱。')}</p>` : nothing}`)}
      ${note('plain', tp('A program you already have, such as FFmpeg, is not picked up. A format works only when its converter is inside the app.', '你部機有 FFmpeg 之類都唔會自動用；要程式自己帶住個轉換器先做到。'))}
    </div>
  </div>`;
}

interface Pdf { name: string; files: Uint8Array[]; refs: PageRef[]; state: PdfState; sel: Set<number>; op: string; every: string; title: string; author: string; said: string; error: string; busy: boolean }
let pdf: Pdf | undefined;

export async function openPdf(f: File): Promise<void> {
  const blank = { name: f.name, files: [], refs: [], sel: new Set<number>(), op: 'arrange', every: '4', title: '', author: '', said: '', busy: false };
  if (f.size > FILE_LIMIT) { pdf = { ...blank, state: { state: 'damaged' }, error: tp('Over the 200 MB limit.', '大過 200 MB。') }; redraw(); return; }
  const bytes = new Uint8Array(await f.arrayBuffer());
  try {
    const state = (await start('inspectPdf', [bytes]).done) as PdfState;
    pdf = { ...blank, files: [bytes], state, error: '' };
    if (state.state === 'open') Object.assign(pdf, { refs: state.info.pages.map((_, i) => ({ file: 0, page: i, turn: 0 })), title: state.info.title, author: state.info.author });
  } catch (e) { pdf = { ...blank, state: { state: 'damaged' }, error: e instanceof Error ? e.message : String(e) }; }
  redraw();
}

async function joinPdf(f: File): Promise<void> {
  const p = pdf!;
  if (f.size > FILE_LIMIT) { p.error = tp(`${f.name} cannot be added: it is over the 200 MB limit.`, `${f.name} 加唔到：大過 200 MB。`); redraw(); return; }
  let bytes: Uint8Array, state: PdfState;
  try {
    bytes = new Uint8Array(await f.arrayBuffer());
    state = (await start('inspectPdf', [bytes]).done) as PdfState;
  } catch (e) { p.error = e instanceof Error ? e.message : String(e); redraw(); return; }
  if (state.state !== 'open') p.error = tp(`${f.name} cannot be added: it is locked or damaged.`, `${f.name} 加唔到：上咗鎖或者壞咗。`);
  else { const n = p.files.push(bytes) - 1; p.refs.push(...state.info.pages.map((_, i) => ({ file: n, page: i, turn: 0 }))); p.error = ''; p.said = ''; }
  redraw();
}

async function savePdf(): Promise<void> {
  const p = pdf!;
  p.busy = true; p.error = ''; p.said = ''; redraw();
  const base = p.name.replace(/\.pdf$/i, '');
  const groups = p.op === 'split' ? splitRefs(p.refs.length, Number(p.every)).map((g) => g.map((r) => p.refs[r.page])) : [p.op === 'extract' ? p.refs.filter((_, i) => p.sel.has(i)) : p.refs];
  try {
    for (const [i, refs] of groups.entries()) {
      const out = (await start('buildPdf', [p.files, refs, { title: p.title, author: p.author }]).done) as Uint8Array;
      const name = freeName(groups.length > 1 ? `${base}-${i + 1}.pdf` : `${base}.pdf`, taken);
      saveBytes(name, out, 'application/pdf');
      record.add({ tool: 'converter', what: 'Saved PDF', name, before: p.files[0].length, after: out.length, kind: 'pdf', sha: sha256(out) });
    }
    p.said = tp(`Saved ${groups.length === 1 ? 'one PDF' : `${groups.length} PDFs`} to your downloads, each opened again and counted.`, `存咗 ${groups.length} 個 PDF 去下載資料夾，每個都開返數過頁數。`);
  } catch (e) { p.error = e instanceof Error ? e.message : String(e); }
  p.busy = false; redraw();
}

function pdfPage(): TemplateResult {
  const chooser = drop({ title: tp('Drop a PDF here', '拖個 PDF 落嚟'), sub: tp('Up to 2,000 pages or 200 MB', '最多 2,000 頁或者 200 MB'), button: tp('Choose a PDF', '揀 PDF'), accept: '.pdf,application/pdf', files: ([f]) => void openPdf(f) });
  const p = pdf;
  if (!p) return chooser;
  if (p.state.state !== 'open') return html`${note('bad', say(p.error) || (p.state.state === 'locked'
    ? tp(`${p.name} is locked with a password. This app cannot open locked PDFs; remove the password in the program that made it.`, `${p.name} 上咗密碼鎖。呢個程式開唔到，要用整佢嗰個程式解鎖先。`)
    : tp(`${p.name} cannot be opened. It may have been cut short while copying. Nothing was changed.`, `${p.name} 開唔到，可能複製時斷咗。乜都冇改。`)))}${chooser}`;
  const info = p.state.info;
  const n = p.refs.length;
  const reorder = (by: -1 | 1) => {
    const order = by < 0 ? [...p.refs.keys()] : [...p.refs.keys()].reverse();
    for (const i of order) { const j = i + by; if (p.sel.has(i) && j >= 0 && j < p.refs.length && !p.sel.has(j)) { [p.refs[i], p.refs[j]] = [p.refs[j], p.refs[i]]; p.sel.delete(i); p.sel.add(j); } }
    p.said = ''; redraw();
  };
  const ops: [string, string][] = [['arrange', tp('Arrange', '排頁')], ['extract', tp('Keep picked pages', '淨係留揀咗嘅')], ['split', tp('Split', '拆開')], ['merge', tp('Join', '合併')], ['meta', tp('Details', '資料')]];
  return html`${info.signed ? note('warn', tp('This PDF is signed. A changed copy no longer carries the signature; the original keeps it.', '呢個 PDF 簽咗名。改過嘅副本唔再帶簽名，原檔就仲有。')) : nothing}
    ${p.said ? note('ok', p.said) : nothing}${p.error ? note('bad', say(p.error)) : nothing}
    <div class="t-split">
      ${panel(p.name, html`<div class="row t-pad">${btn(tp('Turn', '轉'), () => { p.sel.forEach((i) => { p.refs[i] = { ...p.refs[i], turn: (p.refs[i].turn + 90) % 360 }; }); p.said = ''; redraw(); }, { kind: 'text', icon: 'rotate_right', disabled: !p.sel.size })}
          ${btn(tp('Earlier', '移前'), () => reorder(-1), { kind: 'text', icon: 'arrow_back', disabled: !p.sel.size })}${btn(tp('Later', '移後'), () => reorder(1), { kind: 'text', icon: 'arrow_forward', disabled: !p.sel.size })}
          ${btn(tp('Take out', '攞走'), () => { p.refs = p.refs.filter((_, i) => !p.sel.has(i)); p.sel.clear(); p.said = ''; redraw(); }, { kind: 'text', icon: 'delete', disabled: !p.sel.size || p.sel.size >= n })}
          <span class="muted" role="status">${p.sel.size ? tp(`${p.sel.size} picked`, `揀咗 ${p.sel.size} 版`) : tp('Press pages to pick them', '撳頁面嚟揀')}</span></div>
        <div class="t-pages">${p.refs.slice(0, 300).map((r, i) => { const src = r.file === 0 ? info.pages[r.page] : undefined; const turned = ((src?.turn ?? 0) + r.turn) % 360; return html`<button type="button" aria-pressed=${String(p.sel.has(i))} aria-label=${tp(`Page ${i + 1}${turned ? `, turned ${turned} degrees` : ''}`, `第 ${i + 1} 版${turned ? `，轉咗 ${turned} 度` : ''}`)} @click=${() => { if (!p.sel.delete(i)) p.sel.add(i); redraw(); }}><span class="sheet-pic ${src && src.w > src.h ? 'wide' : ''}" style="transform:rotate(${turned}deg)"><i></i><i></i><i></i></span><span>${i + 1}${r.file ? ` (+${r.file})` : ''}</span></button>`; })}</div>
        ${n > 300 ? html`<p class="t-pad muted">${tp(`First 300 of ${n} pages shown. All are saved.`, `淨係畫頭 300 版，共 ${n} 版，儲存時全部都有。`)}</p>` : nothing}`, html`<span class="muted">${n} ${tp('pages', '版')}</span>`)}
      <div class="t-col">
        ${panel(tp('What to do', '想點做'), html`<div class="t-pad t-stack">${select(tp('What to do', '想點做'), p.op, ops, (v) => { p.op = v; p.said = ''; redraw(); })}
          ${p.op === 'split' ? textField(tp('Pages in each', '每份幾版'), p.every, (v) => { p.every = v; redraw(); }, { type: 'number' }) : nothing}
          ${p.op === 'merge' ? drop({ title: tp('Add a PDF', '加個 PDF'), sub: tp('It goes after the last page', '接喺最後一版後面'), button: tp('Choose', '揀檔'), accept: '.pdf,application/pdf', files: ([f]) => void joinPdf(f) }) : nothing}
          ${p.op === 'meta' ? html`${textField(tp('Title', '標題'), p.title, (v) => { p.title = v; })}${textField(tp('Author', '作者'), p.author, (v) => { p.author = v; })}` : nothing}
          <div class="row">${btn(p.busy ? tp('Saving', '儲存緊') : tp('Save as a new PDF', '另存新 PDF'), () => void savePdf(), { icon: 'save', disabled: p.busy || (p.op === 'extract' && !p.sel.size) })}</div>
          <p class="muted">${tp('It does not edit the words on a page. Bookmarks are not carried over.', '唔會改版面上嘅字，書籤唔會帶過去。')}</p></div>`)}
        ${chooser}
      </div>
    </div>`;
}

export function view(params: string[]): TemplateResult {
  const tab = params[0] === 'formats' || params[0] === 'pdf' ? params[0] : 'convert';
  return html`${head(tp('File converter', '檔案轉換'), tp('Change files into another format. They are read on this device and never sent.', '將檔案轉做另一種格式，淨係喺呢部機讀，唔會傳出去。'))}
    ${tabs(tp('Converter sections', '轉換分頁'), tab, [['convert', '#/tools/converter', tp('Convert', '轉換')], ['formats', '#/tools/converter/formats', tp('Formats', '格式')], ['pdf', '#/tools/converter/pdf', tp('PDF pages', 'PDF 頁面')]])}
    ${tab === 'formats' ? formats() : tab === 'pdf' ? pdfPage() : queue()}`;
}
export const _items = () => items;
export const _reset = () => { items = []; picked = 0; pdf = undefined; taken.clear(); };
