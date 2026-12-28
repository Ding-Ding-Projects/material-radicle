// Base64: text, whole files, data URLs, and what was done here.
import { TemplateResult, nothing } from 'lit';
import { html } from '../../words';
import { tp } from '../../i18n';
import { btn, iconBtn, icon, select, toggle, textField } from '../../c';
import { redraw } from '../../load';
import { go } from '../../router';
import { copy, superConfirm } from '../../ui';
import { B64Kind, Base64Error, TextEncodingId, bytesToText, decodeBase64, encodeBase64, parseDataUrl, sha256, size, textToBytes, toHex } from '../../tools/bytes';
import { record, Entry } from '../../tools/record';
import { writeZip } from '../../tools/convert/archive';
import { freeName } from '../../tools/convert/catalog';
import { start, Running, Cancelled } from '../../tools/run';
import { FILE_LIMIT } from '../../tools/files';
import { area, drop, head, note, panel, saveBytes, seg, tabs } from './parts';
import { named, say } from './messages';

const TEXT_LIMIT = 2_000_000;
const t = { dir: 'enc' as 'enc' | 'dec', kind: 'std' as B64Kind, pad: true, strict: true, te: 'utf-8' as TextEncodingId, plain: '', coded: '' };

export interface TextResult { out: string; bytes: number; error?: string; at?: number }
/** What the text page shows for one input. */
export function convertText(input: string, o: typeof t): TextResult {
  if (input.length > TEXT_LIMIT) return { out: '', bytes: 0, error: tp('This is over 2 million characters. Use the Files tab.', '多過二百萬個字，去「檔案」嗰版做啦。') };
  if (!input) return { out: '', bytes: 0 };
  try {
    if (o.dir === 'enc') { const b = textToBytes(input, o.te); return { out: encodeBase64(b, o), bytes: b.length }; }
    const b = decodeBase64(input, o);
    const text = bytesToText(b, o.te);
    return text === null ? { out: '', bytes: b.length, error: tp('These bytes are not text. Open them under Files.', '呢堆 bytes 唔係文字，去「檔案」嗰版開。') } : { out: text, bytes: b.length };
  } catch (e) {
    if (!(e instanceof Base64Error)) return { out: '', bytes: 0, error: say(e instanceof Error ? e.message : String(e)) };
    if (e.code === 'char') return { out: '', bytes: 0, at: e.at, error: tp(`"${e.char}" is not a Base64 character, at place ${e.at + 1}.`, `第 ${e.at + 1} 個位嘅「${e.char}」唔係 Base64 字元。`) };
    return { out: '', bytes: 0, error: e.code === 'short' ? tp('The text is cut off, or its = signs are missing.', '段字斷咗，或者少咗 = 號。') : tp('The = signs are wrong for this length.', '呢個長度唔應該有咁多 = 號。') };
  }
}

const section = () => tabs(tp('Base64 sections', 'Base64 分頁'), current, [
  ['text', '#/tools/base64', tp('Text', '文字')], ['files', '#/tools/base64/files', tp('Files', '檔案')],
  ['data-url', '#/tools/base64/data-url', tp('Data URLs', 'Data URL')], ['history', '#/tools/base64/history', tp('History', '紀錄')]]);
let current = 'text';

const options = () => html`<div class="t-options">
  ${select(tp('Kind', '種類'), t.kind, [['std', tp('Standard', '標準')], ['url', tp('Web address safe', '網址安全')], ['mime', tp('Email, 76 a line', '電郵，每行 76 個字')]], (v) => { t.kind = v as B64Kind; redraw(); })}
  ${select(tp('Text is', '文字編碼'), t.te, [['utf-8', 'UTF-8'], ['utf-16le', 'UTF-16'], ['latin1', 'Latin-1']], (v) => { t.te = v as TextEncodingId; redraw(); })}
  ${toggle(tp('Padding with =', '用 = 補位'), t.pad, (v) => { t.pad = v; redraw(); })}
  ${t.dir === 'dec' ? toggle(tp('Strict', '嚴格'), t.strict, (v) => { t.strict = v; redraw(); }, tp('Stop at anything out of place. Off skips spaces and allows missing = signs.', '見到唔妥就停。熄咗就會跳過空格，少咗 = 都收。')) : nothing}
</div>`;

function textPage(): TemplateResult {
  const enc = t.dir === 'enc';
  const input = enc ? t.plain : t.coded;
  const r = convertText(input, t);
  const set = (v: string) => { if (enc) t.plain = v; else t.coded = v; redraw(); };
  const note1 = () => record.add({ tool: 'base64', what: enc ? 'Encoded' : 'Decoded', name: tp('Text', '文字'), before: enc ? textToBytes(input, t.te).length : input.length, after: r.out.length, kind: t.kind, sha: sha256(textToBytes(enc ? input : r.out, 'utf-8')), content: input });
  return html`
    <div class="row t-bar">${seg(tp('Direction', '方向'), t.dir, [['enc', tp('Encode', '編碼')], ['dec', tp('Decode', '解碼')]], (v) => { t.dir = v as 'enc'; redraw(); })}
      ${btn(tp('Use the result as input', '用結果做輸入'), () => { if (enc) { t.coded = r.out; t.dir = 'dec'; } else { t.plain = r.out; t.dir = 'enc'; } redraw(); }, { kind: 'text', icon: 'swap_horiz', disabled: !r.out })}</div>
    <div class="t-two">
      ${panel(enc ? tp('Text', '文字') : 'Base64', html`<div class="t-pad">${area(tp('Input', '輸入'), input, set, { id: 'b64-input' })}<p class="muted">${input.length.toLocaleString('en')} ${tp('characters', '個字')}</p></div>`, html`${btn(tp('Clear', '清除'), () => set(''), { kind: 'text', disabled: !input })}`)}
      ${panel(enc ? 'Base64' : tp('Text', '文字'), html`<div class="t-pad">
        ${r.error ? html`${note('bad', r.error)}${r.at !== undefined ? html`<pre class="t-spot">${input.slice(Math.max(0, r.at - 24), r.at)}<mark>${String.fromCodePoint(input.codePointAt(r.at) ?? 32)}</mark>${input.slice(r.at + 1, r.at + 24)}</pre>` : nothing}` : area(tp('Result', '結果'), r.out, () => {}, { readonly: true, id: 'b64-out' })}
        <p class="muted" role="status">${r.out ? `${r.out.length.toLocaleString('en')} ${tp('characters', '個字')}, ${size(r.bytes)}` : input ? nothing : tp('The result shows here as you type.', '你一路打，結果一路出。')}</p></div>`,
        html`${btn(tp('Copy', '複製'), () => { note1(); void copy(r.out, 'Result'); }, { important: true, icon: 'content_copy', disabled: !r.out })}${btn(tp('Save', '儲存'), () => { note1(); saveBytes(enc ? 'text.base64.txt' : 'decoded.txt', r.out, 'text/plain'); }, { kind: 'text', icon: 'download', disabled: !r.out })}`)}
    </div>
    ${panel(tp('How', '點做'), html`<div class="t-pad">${options()}</div>`)}`;
}

interface Job { id: number; name: string; dir: 'enc' | 'dec'; size: number; pct: number; state: 'working' | 'done' | 'failed' | 'stopped'; out?: Uint8Array; outName: string; sha?: string; error?: string; run?: Running<unknown>; stop?: boolean }
const jobs: Job[] = [];
let picked = 0, look: 'pic' | 'hex' = 'pic', nextId = 1;

const decodedName = (name: string) => name.replace(/(\.base64)?(\.txt)?$|\.b64$/i, '') || 'decoded.bin';
export async function addFile(file: File, dir: 'enc' | 'dec'): Promise<void> {
  const job: Job = { id: nextId++, name: file.name, dir, size: file.size, pct: 0, state: 'working', outName: dir === 'enc' ? `${file.name}.base64.txt` : decodedName(file.name) };
  jobs.unshift(job); picked = job.id;
  if (file.size > FILE_LIMIT) { job.state = 'failed'; job.error = tp('This file is over the 200 MB limit. Nothing was read.', '個檔大過 200 MB 上限，一啲都冇讀。'); redraw(); return; }
  redraw();
  // One file at a time: many large files read at once would run the device out of memory.
  queue = queue.then(() => work(job, file, dir));
  await queue;
}
let queue: Promise<void> = Promise.resolve();
async function work(job: Job, file: File, dir: 'enc' | 'dec'): Promise<void> {
  try {
    if (job.stop) throw new Cancelled('Stopped.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (job.stop) throw new Cancelled('Stopped.');
    const running = start(dir === 'enc' ? 'encodeFile' : 'decodeFile', [bytes, { kind: t.kind, pad: t.pad, strict: false }], (p) => { job.pct = Math.round(p * 100); redraw(); });
    job.run = running;
    const r = (await running.done) as { data: Uint8Array; sha: string; checked: boolean };
    if (!r.checked) throw new Error(tp('The check did not match, so the result was thrown away.', '核對唔啱，結果已經掉咗。'));
    Object.assign(job, { state: 'done', pct: 100, out: r.data, sha: r.sha });
    record.add({ tool: 'base64', what: dir === 'enc' ? 'Encoded' : 'Decoded', name: file.name, before: file.size, after: r.data.length, kind: t.kind, sha: r.sha });
  } catch (e) {
    job.state = e instanceof Cancelled ? 'stopped' : 'failed';
    job.error = e instanceof Cancelled ? undefined : e instanceof Error ? e.message : String(e);
  }
  redraw();
}

const PICTURES: [number[], string][] = [[[0x89, 0x50, 0x4e, 0x47], 'image/png'], [[0xff, 0xd8, 0xff], 'image/jpeg'], [[0x47, 0x49, 0x46, 0x38], 'image/gif']];
const urls = new Map<number, string>();
function preview(job: Job): TemplateResult {
  const out = job.out!;
  const picture = PICTURES.find(([sig]) => sig.every((v, i) => out[i] === v))?.[1];
  if (picture && look === 'pic') {
    if (!urls.has(job.id)) urls.set(job.id, URL.createObjectURL(new Blob([out as BlobPart], { type: picture })));
    return html`<img class="t-preview" src=${urls.get(job.id)!} alt=${job.outName}>`;
  }
  // The cut is moved back off the middle of a letter, or good text would look like bytes.
  let cut = Math.min(4000, out.length);
  while (cut < out.length && cut > 0 && (out[cut] & 0xc0) === 0x80) cut--;
  const text = look === 'pic' ? bytesToText(out.subarray(0, cut), 'utf-8') : null;
  // Shown as text, never as a page: a web page inside the file cannot run here.
  if (text !== null) return html`<pre class="t-pre">${text}${out.length > 4000 ? '\n…' : ''}</pre>`;
  const rows = Array.from({ length: Math.min(16, Math.ceil(out.length / 8)) }, (_, i) => { const row = out.subarray(i * 8, i * 8 + 8); return `${(i * 8).toString(16).padStart(4, '0')}  ${(toHex(row).match(/../g) ?? []).join(' ').padEnd(23)}  ${Array.from(row, (b) => (b > 31 && b < 127 ? String.fromCharCode(b) : '.')).join('')}`; });
  return html`<pre class="t-pre">${rows.join('\n')}</pre>`;
}

function filesPage(): TemplateResult {
  const job = jobs.find((j) => j.id === picked);
  return html`
    ${note('plain', tp('A browser cannot write beside your file, so results are saved to your downloads.', '瀏覽器唔可以喺原檔旁邊寫嘢，結果會存去下載資料夾。'))}
    <div class="t-two">
      ${drop({ title: tp('Encode files', '編碼檔案'), sub: tp('Makes name.ext.base64.txt. Up to 200 MB each.', '整出 name.ext.base64.txt，每個最多 200 MB。'), button: tp('Choose', '揀檔'), multiple: true, files: (f) => f.forEach((x) => void addFile(x, 'enc')) })}
      ${drop({ title: tp('Decode files', '解碼檔案'), sub: tp('Gives back the file with its own name.', '還返原本個檔，名都一樣。'), button: tp('Choose', '揀檔'), multiple: true, files: (f) => f.forEach((x) => void addFile(x, 'dec')) })}
    </div>
    ${!jobs.length ? html`<p class="muted">${tp('Nothing here yet. Encoding uses the kind chosen under Text.', '未有嘢。編碼會用「文字」版揀咗嘅種類。')}</p>` : html`<div class="t-split">
      ${panel(tp('Files', '檔案'), html`<ul class="t-list">${jobs.map((j) => html`<li class=${j.id === picked ? 'on' : ''}><button type="button" aria-pressed=${String(j.id === picked)} @click=${() => { picked = j.id; redraw(); }}>${icon(j.dir === 'enc' ? 'text_snippet' : 'draft')}<span class="t-grow"><strong>${j.name}</strong><span class="muted">${size(j.size)}${j.out ? ` → ${size(j.out.length)}` : ''}</span></span><span class="t-badge ${j.state}">${j.state === 'done' ? tp('Done, checked', '做好，核對咗') : j.state === 'failed' ? tp('Failed', '失敗') : j.state === 'stopped' ? tp('Stopped', '停咗') : `${j.pct}%`}</span></button>${j.state === 'working' ? iconBtn('close', tp('Cancel', '取消'), () => { j.stop = true; if (j.run) j.run.cancel(); else { j.state = 'stopped'; redraw(); } }) : iconBtn('delete', tp(`Take ${j.name} out`, `攞走 ${j.name}`), () => { jobs.splice(jobs.indexOf(j), 1); URL.revokeObjectURL(urls.get(j.id) ?? ''); urls.delete(j.id); redraw(); })}</li>`)}</ul>`, btn(tp('Save all as ZIP', '全部存做 ZIP'), () => { const taken = new Set<string>(); saveBytes('base64-results.zip', writeZip(Object.fromEntries(jobs.filter((j) => j.out).map((j) => [freeName(j.outName, taken), j.out!]))), 'application/zip'); }, { kind: 'text', icon: 'folder_zip', disabled: jobs.filter((j) => j.out).length < 2 }))}
      ${job ? panel(job.outName, html`<div class="t-pad t-stack">
        ${job.error ? note('bad', say(job.error)) : nothing}
        ${job.out ? html`${seg(tp('Look as', '睇法'), look, [['pic', tp('Content', '內容')], ['hex', 'Hex']], (v) => { look = v as 'pic'; redraw(); })}${preview(job)}
          <dl class="t-facts"><dt>${tp('Size', '大小')}</dt><dd>${size(job.out.length)}</dd><dt>SHA-256</dt><dd class="mono">${job.sha}</dd></dl>
          <div class="row">${btn(tp('Save the result', '儲存結果'), () => saveBytes(job.outName, job.out!), { icon: 'download' })}</div>` : nothing}</div>`) : nothing}
    </div>`}`;
}

const u = { type: 'text/plain', src: '', url: '', file: '', note: '' };
function dataUrlPage(): TemplateResult {
  const okType = /^[\w.+-]+\/[\w.+-]+$/.test(u.type);
  const made = u.file || (okType && u.src && u.src.length <= TEXT_LIMIT ? `data:${u.type}${u.type.startsWith('text/') || /svg|json|xml/.test(u.type) ? ';charset=utf-8' : ''};base64,${encodeBase64(textToBytes(u.src, 'utf-8'))}` : '');
  let parsed: ReturnType<typeof parseDataUrl> | undefined, error = '';
  if (u.url.trim()) { try { parsed = parseDataUrl(u.url); } catch (e) { error = e instanceof Error ? e.message : String(e); } }
  const content = parsed ? bytesToText(parsed.bytes, 'utf-8') : null;
  const ext = ({ 'text/plain': 'txt', 'image/svg+xml': 'svg', 'image/png': 'png', 'image/jpeg': 'jpg', 'text/html': 'html', 'application/json': 'json' } as Record<string, string>)[parsed?.type ?? ''] ?? 'bin';
  return html`<div class="t-two">
    ${panel(tp('Make one', '整一個'), html`<div class="t-pad t-stack">
      ${textField(tp('Type', '類型'), u.type, (v) => { u.type = v.trim(); u.file = ''; redraw(); })}
      ${area(tp('Content', '內容'), u.src, (v) => { u.src = v; u.file = ''; redraw(); }, { rows: 5 })}
      ${drop({ title: tp('Or take a file', '或者用檔案'), sub: tp('Up to 2 MB', '最多 2 MB'), button: tp('Choose', '揀檔'), files: ([f]) => { u.note = ''; if (f.size > TEXT_LIMIT) { u.note = tp(`${f.name} is over 2 MB, so no address was made.`, `${f.name} 大過 2 MB，冇整地址。`); redraw(); return; } void f.arrayBuffer().then((b) => { u.type = f.type || 'application/octet-stream'; u.file = `data:${u.type};base64,${encodeBase64(new Uint8Array(b))}`; u.url = u.file; redraw(); }); } })}
      ${u.note ? note('bad', u.note) : nothing}
      ${!okType ? note('bad', tp('A type looks like image/png or text/plain.', '類型要好似 image/png 或者 text/plain 咁。')) : nothing}
      ${area(tp('The address', '個地址'), made, () => {}, { rows: 4, readonly: true })}
      ${made.length > 32_000 ? note('warn', tp('Over 32 kB. Some places cut long addresses.', '過咗 32 kB，有啲地方會斬短長地址。')) : nothing}
      <div class="row">${btn(tp('Copy the address', '複製地址'), () => void copy(made, 'Address'), { icon: 'content_copy', disabled: !made })}${btn(tp('Copy as CSS', '複製做 CSS'), () => void copy(`url("${made}")`, 'CSS'), { kind: 'text', disabled: !made })}</div></div>`)}
    ${panel(tp('Take one apart', '拆開一個'), html`<div class="t-pad t-stack">
      ${area(tp('Data address', 'Data 地址'), u.url, (v) => { u.url = v; redraw(); }, { rows: 5, id: 'b64-url' })}
      ${error ? note('bad', say(error)) : nothing}
      ${parsed ? html`<dl class="t-facts"><dt>${tp('Type', '類型')}</dt><dd>${parsed.type}</dd><dt>${tp('Extra', '其他')}</dt><dd>${parsed.extra || tp('None', '冇')}</dd><dt>${tp('Written as', '寫法')}</dt><dd>${parsed.base64 ? 'Base64' : tp('Plain, with % signs', '純文字，用 % 號')}</dd><dt>${tp('Content', '內容')}</dt><dd>${size(parsed.bytes.length)}</dd></dl>
        <pre class="t-pre">${content === null ? tp('Not text. Save it to look at it.', '唔係文字，存低先睇到。') : content.slice(0, 4000)}</pre>
        <div class="row">${btn(tp('Save the content', '儲存內容'), () => saveBytes(`content.${ext}`, parsed!.bytes), { kind: 'tonal', icon: 'download' })}</div>` : nothing}</div>`)}
  </div>`;
}

let chosen = 0;
function historyPage(): TemplateResult {
  const s = record.read();
  const list = s.list.map((e, i) => ({ e, i })).filter((x) => x.e.tool === 'base64');
  const e: Entry | undefined = (list.find((x) => x.i === chosen) ?? list[0])?.e;
  const keep = panel(tp('Keeping', '保留'), html`<div class="t-pad t-stack">${toggle(tp('Keep the content too', '連內容一齊留'), s.keep, (v) => { record.setKeep(v); redraw(); }, tp('Off, only names, sizes and sums are kept. On, small text entries also hold their content, on this device.', '熄咗淨係留名、大細同核對碼。開咗細嘅文字紀錄會連內容留喺呢部機。'))}
    <div class="row">${btn(tp('Clear history', '清除紀錄'), () => { void superConfirm(tp('the conversion history', '轉換紀錄'), 'history', tp('Clear', '清除')).then((yes) => { if (yes) { record.clear(); redraw(); } }); }, { kind: 'outlined', icon: 'delete', disabled: !s.list.length })}</div></div>`);
  if (!list.length) return html`${note('plain', tp('No conversions yet. Copy, save or convert a file and it is listed here.', '仲未轉過嘢。複製、儲存或者轉一個檔，就會列喺度。'))}${keep}`;
  return html`<div class="t-split">
    ${panel(tp('Conversions', '轉換紀錄'), html`<ul class="t-list">${list.map(({ e: x, i }) => html`<li class=${x === e ? 'on' : ''}><button type="button" aria-pressed=${String(x === e)} @click=${() => { chosen = i; redraw(); }}><span class="t-grow ${i < s.cut ? 'undone' : ''}"><strong>${say(x.what)} ${x.name}</strong><span class="muted">${size(x.before)} → ${size(x.after)}, ${new Date(x.at).toLocaleString(undefined, { hour12: false })}</span></span>${i < s.cut ? html`<span class="t-badge">${tp('Undone', '復原咗')}</span>` : nothing}</button></li>`)}</ul>`,
      html`${btn(tp('Undo', '復原'), () => { record.undo(); redraw(); }, { kind: 'text', icon: 'undo', disabled: s.cut >= s.list.length })}${btn(tp('Redo', '重做'), () => { record.redo(); redraw(); }, { kind: 'text', icon: 'redo', disabled: !s.cut })}`)}
    <div class="t-col">
      ${e ? panel(e.name, html`<div class="t-pad t-stack"><dl class="t-facts"><dt>${tp('Done', '做咗')}</dt><dd>${say(e.what)}</dd><dt>${tp('Kind', '種類')}</dt><dd>${e.kind === 'std' ? tp('Standard', '標準') : e.kind === 'url' ? tp('Web address safe', '網址安全') : e.kind === 'mime' ? tp('Email, 76 a line', '電郵，每行 76 個字') : named(e.kind)}</dd><dt>SHA-256</dt><dd class="mono">${e.sha}</dd><dt>${tp('Content', '內容')}</dt><dd>${e.content === undefined ? tp('Not kept', '冇留') : tp('Kept on this device', '留喺呢部機')}</dd></dl>
        <div class="row">${e.content !== undefined ? btn(tp('Do it again', '再做一次'), () => { if (e.what === 'Encoded') { t.dir = 'enc'; t.plain = e.content!; } else { t.dir = 'dec'; t.coded = e.content!; } go('#/tools/base64'); }, { icon: 'replay' }) : nothing}${btn(tp('Save the record', '儲存紀錄'), () => saveBytes('base64-record.json', JSON.stringify(e, null, 2), 'application/json'), { kind: 'text' })}</div></div>`) : nothing}
      ${keep}
    </div>
  </div>`;
}

export function view(params: string[]): TemplateResult {
  current = ['files', 'data-url', 'history'].includes(params[0]) ? params[0] : 'text';
  return html`${head('Base64', tp('Write any bytes as plain letters, and read them back.', '將任何 bytes 寫成字母，又讀得返。'))}${section()}
    ${current === 'files' ? filesPage() : current === 'data-url' ? dataUrlPage() : current === 'history' ? historyPage() : textPage()}`;
}
