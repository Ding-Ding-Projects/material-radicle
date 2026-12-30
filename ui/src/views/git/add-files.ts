// "Add files": copies files and folders from this computer into a working copy, wherever the
// working copy lives (this computer or a host). Drag and drop, several at once, any file name.
// Each file is sent in pieces and resumes; it appears under Changes only when it is complete.
import { curious } from '../../curious';
import { nothing, TemplateResult } from 'lit';
import { btn, icon, select, textField } from '../../c';
import { runBridge } from '../../bridge';
import { apiBase } from '../../api';
import { refresh } from '../../load';
import { sound, toast } from '../../ui';
import { html } from '../../words';
import { bi } from '../github/l';

interface Item { file: File; rel: string; sent: number; state: 'wait' | 'send' | 'done' | 'skip' | 'fail'; note: string; path?: string }
interface State { folder: string; conflict: 'keep' | 'replace' | 'skip'; items: Item[]; busy: boolean; over: boolean }
const states = new Map<string, State>();
const PIECE = 4 * 1024 * 1024;
/** Above this a file is offered as a Cheap LFS file. */
export const LARGE = 50 * 1024 * 1024;

const mb = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);
const stateOf = (dir: string): State => { let s = states.get(dir); if (!s) { s = { folder: '', conflict: 'keep', items: [], busy: false, over: false }; states.set(dir, s); } return s; };
const desktop = () => (globalThis as any).materialRadicle?.bridge as undefined | { run(op: unknown): Promise<{ ok: boolean; output: string; error?: string }> };
const read = <T,>(text: string): T | null => { try { return JSON.parse(text) as T; } catch { return null; } };

async function sendPiece(id: string, offset: number, blob: Blob): Promise<{ ok: boolean; received?: number; done?: boolean; path?: string; error?: string }> {
  const d = desktop();
  if (d) {
    const r = await d.run({ op: 'work-file-piece', id, offset, data: new Uint8Array(await blob.arrayBuffer()) });
    const v = read<{ received?: number; done?: boolean; path?: string }>(r.output) ?? {};
    return { ok: r.ok, ...v, error: r.error };
  }
  const { csrfToken, hostStatus } = await import('../../auth');
  if (!csrfToken()) await hostStatus().catch(() => null);
  const res = await fetch(`${apiBase()}/bridge/workfile/${id}?offset=${offset}`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream', 'x-csrf-token': csrfToken() }, body: blob });
  const v = await res.json().catch(() => ({})) as { received?: number; done?: boolean; path?: string; error?: string };
  return { ok: res.ok, ...v };
}

async function sendOne(dir: string, s: State, it: Item, update: () => void): Promise<void> {
  it.state = 'send'; update();
  const start = await runBridge({ op: 'work-file-start', dir, path: it.rel, size: it.file.size, conflict: s.conflict } as never);
  const v = read<{ id?: string; skipped?: boolean; done?: boolean; path?: string }>(start.output);
  if (!start.ok || !v) { it.state = 'fail'; it.note = start.error ?? ''; return; }
  if (v.skipped) { it.state = 'skip'; it.note = bi('A file with that name is already there, so it was skipped.', '已經有同名嘅檔，所以跳過咗。'); return; }
  if (v.done) { it.state = 'done'; it.path = v.path; return; }
  let at = 0;
  for (let tries = 0; at < it.file.size;) {
    const r = await sendPiece(v.id!, at, it.file.slice(at, at + PIECE));
    if (r.done) { it.state = 'done'; it.path = r.path; it.sent = it.file.size; return; }
    if (typeof r.received === 'number') { at = r.received; it.sent = at; update(); tries = r.ok ? 0 : tries + 1; }
    else tries++;
    if (tries > 4) { it.state = 'fail'; it.note = r.error ?? bi('The host stopped answering. Add the file again to try once more.', '主機冇再回應。再加一次個檔試下。'); return; }
  }
  it.state = 'done'; it.path = it.rel;
}

async function addAll(dir: string, files: File[], update: () => void, onLarge?: (path: string) => void): Promise<void> {
  const s = stateOf(dir);
  const base = s.folder.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const items: Item[] = files.map((file) => {
    const inner = ((file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name).replace(/\\/g, '/');
    return { file, rel: base ? `${base}/${inner}` : inner, sent: 0, state: 'wait', note: '' };
  });
  s.items = [...items, ...s.items.filter((i) => i.state !== 'done')].slice(0, 200);
  s.busy = true; update();
  for (const it of items) { await sendOne(dir, s, it, update); update(); }
  s.busy = false;
  const added = items.filter((i) => i.state === 'done');
  if (added.length) { toast(bi(`Added ${added.length} file${added.length === 1 ? '' : 's'}. They are under Changes, ready to commit.`, `加咗 ${added.length} 個檔，喺「改動」度，可以 commit。`)); sound('success'); }
  if (items.some((i) => i.state === 'fail')) sound('error');
  for (const it of added) if (onLarge && it.file.size > LARGE && it.path) onLarge(it.path);
  refresh('git:');
  update();
}

/** The card. `folder` fills in where files go; `onLarge` is called for each large file added. */
export function addFilesCard(dir: string, update: () => void, o: { title?: string; folder?: string; onLarge?: (path: string) => void } = {}): TemplateResult {
  const s = stateOf(dir);
  if (o.folder !== undefined && !s.items.length && !s.folder) s.folder = o.folder;
  const pick = (folder: boolean) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    if (folder) (input as HTMLInputElement & { webkitdirectory: boolean }).webkitdirectory = true;
    input.addEventListener('change', () => { if (input.files?.length) void addAll(dir, [...input.files], update, o.onLarge); });
    input.click();
  };
  const total = s.items.reduce((n, i) => n + i.file.size, 0);
  const sent = s.items.reduce((n, i) => n + (i.state === 'done' ? i.file.size : i.sent), 0);
  const pct = total ? Math.round((sent / total) * 100) : 0;
  return html`<section class="add-files">
    <h2 class="md-typescale-title-large">${o.title ?? bi('Add files from this computer', '由呢部電腦加檔')}</h2>
    <div class="path-drop ${s.over ? 'over' : ''}" role="button" tabindex="0" aria-label=${bi('Drop files or folders here', '將檔案或者資料夾拖到呢度')}
      @dragover=${(e: DragEvent) => { e.preventDefault(); if (!s.over) { s.over = true; update(); } }}
      @dragleave=${() => { s.over = false; update(); }}
      @drop=${(e: DragEvent) => { e.preventDefault(); s.over = false; const files = [...(e.dataTransfer?.files ?? [])]; if (files.length) void addAll(dir, files, update, o.onLarge); else update(); }}
      @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(false); } }}>
      ${icon('upload_file')}<span>${bi('Drop files or folders here. The originals stay where they are.', '將檔案或者資料夾拖到呢度。原本嘅檔會留喺原位。')}</span></div>
    <div class="row">${textField(bi('Into this folder in the repository', '放入倉庫呢個資料夾'), s.folder, (v) => { s.folder = v; }, { placeholder: bi('the top of the repository', '倉庫最頂') })}
      ${select(bi('If a file is already there', '如果已經有同名嘅檔'), s.conflict, [['keep', bi('Keep both', '兩個都留')], ['replace', bi('Replace it', '取代佢')], ['skip', bi('Skip it', '跳過')]], (v) => { s.conflict = v as State['conflict']; update(); })}</div>
    <div class="row">${btn(bi('Add files', '加檔案'), () => pick(false), { kind: 'tonal', icon: 'note_add', disabled: s.busy })}${btn(bi('Add a folder', '加資料夾'), () => pick(true), { kind: 'tonal', icon: 'create_new_folder', disabled: s.busy })}</div>
    ${s.items.length ? html`<div class="steps-run"><div class="steps-bar ${s.busy ? 'moving' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${pct}><i style="width:${pct}%"></i></div>
      <p class="steps-status">${s.busy ? bi(`Sending ${mb(sent)} of ${mb(total)}`, `傳緊 ${mb(sent)} / ${mb(total)}`) : bi('Finished', '完成')}</p>
      ${s.busy ? curious(() => ({ job: 'Adding files', state: 'running', done: s.items.reduce((n, i) => n + i.sent, 0), total: s.items.reduce((n, i) => n + i.file.size, 0), unit: 'bytes',
        stages: s.items.map((i, n) => ({ stage: `File ${n + 1}`, state: i.state === 'done' ? 'done' as const : i.state === 'fail' ? 'failed' as const : i.state === 'send' ? 'running' as const : i.state === 'skip' ? 'skipped' as const : 'waiting' as const, done: i.sent, total: i.file.size, unit: 'bytes' })) })) : nothing}
      <ol class="steps-list">${s.items.slice(0, 50).map((i) => html`<li class=${i.state === 'done' ? 's-done' : i.state === 'fail' ? 's-fail' : i.state === 'send' ? 's-run' : i.state === 'skip' ? 's-warn' : 's-wait'}>${icon(i.state === 'done' ? 'check_circle' : i.state === 'fail' ? 'error' : i.state === 'send' ? 'progress_activity' : i.state === 'skip' ? 'remove_circle_outline' : 'radio_button_unchecked')}
        <span><strong data-user-text>${i.path ?? i.rel}</strong><small>${mb(i.file.size)}${i.state === 'send' ? ` · ${mb(i.sent)}` : ''}${i.file.size > LARGE ? ` · ${bi('large: kept with Cheap LFS', '大檔：用 Cheap LFS 保存')}` : ''}${i.note ? ` · ${i.note}` : ''}</small></span></li>`)}</ol></div>` : nothing}
  </section>`;
}
