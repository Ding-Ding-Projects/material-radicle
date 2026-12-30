// The pages of Storage. Everything here runs on the phone; nothing is sent anywhere.
import { nothing, type TemplateResult } from 'lit';
import { html } from '../../ui/src/words';
import { tp } from '../../ui/src/i18n';
import { btn, icon, iconBtn, progress, select, toggle } from '../../ui/src/c';
import { confirm, formatTime, promptText, record, sound, superConfirm, toast } from '../../ui/src/ui';
import { openModal } from '../../ui/src/modal';
import { filterBy, newSearch, searchBox } from '../../ui/src/regex/search-box';
import type { Location } from '../../ui/src/router';
import { actionSheet, bar, big, note, passField, rows, size, type Row } from './parts.ts';
import * as v from './vault.ts';
import { fromBlob } from './storage/disk.ts';
import type { CopyInfo, Item } from './storage/storage.ts';
import { saveFile } from './native.ts';

const HOME = '#/my-storage';
const { vault, storage } = v;
const said = (e: unknown): string => String((e as Error)?.message ?? e);
const files = (n: number) => tp(`${n} file${n === 1 ? '' : 's'}`, `${n} 個檔案`);
const faceName = () => (vault.face.kind === 'face' ? tp('face', '面容') : tp('fingerprint', '指紋'));

const KINDS: [RegExp, string][] = [[/^image\//, 'image'], [/^video\//, 'movie'], [/^audio\//, 'music_note'], [/pdf$/, 'picture_as_pdf'], [/zip|compressed|tar|7z/, 'folder_zip'], [/^text\/|json|xml|msword|document/, 'description']];
const markOf = (i: Item) => KINDS.find(([re]) => re.test(i.type))?.[1] ?? 'draft';
const when = (ms: number) => formatTime(ms);

const head = (title: string, acts?: TemplateResult): TemplateResult => html`<header class="phone-head"><h1>${title}</h1>${acts ? html`<div class="row">${acts}</div>` : nothing}</header>`;
const shape = (name: string): TemplateResult => html`<div class="phone-shape" aria-hidden="true">${icon(name)}</div>`;

export function storagePage(l: Location, draw: () => void): TemplateResult {
  void v.begin();
  const [page, arg] = l.params;
  if (vault.state !== 'open') closeFile();
  const inner = (): TemplateResult => {
    if (vault.problem) return html`${head(tp('Storage', '儲存'))}${note('error', vault.problem, 'bad')}`;
    if (!vault.started) return html`${head(tp('Storage', '儲存'))}${progress()}`;
    if (page === 'restore') return restorePage(draw);
    if (vault.state === 'none') return page === 'password' ? makePage(draw) : firstPage();
    if (vault.state === 'broken') return brokenPage(draw);
    if (vault.state === 'locked') return lockedPage(draw);
    if (page === 'settings') return settingsPage(draw);
    if (page === 'change') return changePage(draw);
    if (page === 'backup') return backupPage(draw);
    if (page === 'file' && arg) return filePage(arg, draw);
    return listPage(page === 'folder' ? arg ?? '' : '', draw);
  };
  return html`<div class="phone-page">${inner()}</div>`;
}

// --- Before there is a Storage ---

function firstPage(): TemplateResult {
  return html`${head(tp('Storage', '儲存'))}
    <div class="phone-hero">${shape('lock')}<h2>${tp('A locked place for your own files', '一個鎖得住嘅地方，放自己嘅檔案')}</h2><p>${tp('Photos, papers, videos, anything. Files and their names are encrypted on this phone.', '相、文件、影片，乜都得。檔案同檔名都喺呢部電話加密。')}</p></div>
    ${rows([
      { icon: 'password', title: tp('One password, typed once', '一個密碼，打一次'), detail: tp('Then it stays open on this phone', '之後喺呢部電話就一直開住') },
      { icon: 'smartphone', title: tp('Only on this phone', '淨係喺呢部電話'), detail: tp('Never sent to Radicle or a host', '唔會傳去 Radicle 或者主機') },
      { icon: 'save', title: tp('You make the backup copies', '備份由你自己整'), detail: tp('Deleting the app deletes the files', '刪咗個程式，啲檔案就冇咗') },
    ])}
    ${big(tp('Choose a password', '揀個密碼'), () => { location.hash = `${HOME}/password`; }, { icon: 'lock', shine: true })}
    ${big(tp('I have a backup copy', '我有備份'), () => { location.hash = `${HOME}/restore`; }, { icon: 'restore', tonal: true })}`;
}

const typed = { now: '', first: '', again: '', sure: false, problem: '', busy: false };
const wipe = () => { Object.assign(typed, { now: '', first: '', again: '', sure: false, problem: '', busy: false }); };

/** A rough guess, so a very weak password is noticed. It is a hint and never a promise. */
function strength(p: string): { part: number; word: string; weak: boolean } {
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(p)).length;
  const same = new Set(p.toLowerCase()).size;
  const bits = Math.min(p.length, same * 2.5) * [0, 3.2, 4, 4.6, 5.2][kinds];
  const words = p.trim().split(/[\s-]+/).filter((w) => w.length > 2).length;
  const n = Math.max(bits, words >= 4 ? words * 13 : 0) / 75;
  return n < .5 ? { part: Math.max(.05, n), word: tp('Easy to guess', '好易估中'), weak: true } : n < .8 ? { part: n, word: tp('Fair', '還可以'), weak: false } : { part: Math.min(1, n), word: tp('Strong', '夠強'), weak: false };
}

const MIN = 8;
function twoFields(draw: () => void): TemplateResult {
  const s = strength(typed.first);
  return html`${passField(tp('Password', '密碼'), typed.first, (x) => { typed.first = x; typed.problem = ''; draw(); }, 'new-password', tp('Four or more unrelated words are easy to remember and hard to guess', '四個或者以上冇關係嘅字，易記又難估'))}
    ${typed.first ? html`<div class="phone-strength ${s.weak ? 'weak' : ''}">${bar(s.part)}<span>${s.word}</span></div>` : nothing}
    ${passField(tp('The same password again', '再打一次'), typed.again, (x) => { typed.again = x; typed.problem = ''; draw(); }, 'new-password')}
    ${note('warning', html`<strong>${tp('There is no way back in without it.', '冇咗佢就入唔返去。')}</strong> ${tp('Nobody can reset it: not us, not Apple, not Google. If you forget it, the files are gone.', '冇人重設到：我哋唔得，Apple 唔得，Google 都唔得。唔記得咗，啲檔案就冇咗。')}`, 'bad')}
    <label class="phone-sure"><input type="checkbox" .checked=${typed.sure} @change=${(e: Event) => { typed.sure = (e.target as HTMLInputElement).checked; draw(); }}><span>${tp('I have it written down or saved in a password manager', '我抄低咗，或者存咗喺密碼管理程式')}</span></label>`;
}
const why = (): string => (typed.first.length < MIN ? tp(`Use at least ${MIN} characters.`, `最少 ${MIN} 個字。`) : typed.first !== typed.again ? tp('The two passwords are not the same yet.', '兩個密碼仲未一樣。') : !typed.sure ? tp('Tick the box first.', '剔咗個格先。') : '');

/** Runs the slow part with the button greyed, and says what went wrong. */
async function work(draw: () => void, job: () => Promise<void>): Promise<boolean> {
  typed.busy = true; typed.problem = ''; draw();
  try { await job(); wipe(); draw(); return true; } catch (e) { typed.busy = false; typed.problem = said(e); sound('invalid'); draw(); return false; }
}

const foot = (label: string, act: () => void, ic: string): TemplateResult => html`${typed.problem ? note('error', typed.problem, 'bad') : nothing}
  ${big(typed.busy ? tp('Working…', '做緊…') : label, act, { icon: ic, off: typed.busy || !!why(), why: why(), shine: true })}<p class="phone-why" role="status">${typed.busy ? '' : why()}</p>`;

function makePage(draw: () => void): TemplateResult {
  return html`${head(tp('Choose a password', '揀個密碼'))}${twoFields(draw)}
    ${foot(tp('Make Storage', '整儲存'), () => void work(draw, () => v.make(typed.first)).then((ok) => { if (ok) { location.replace(HOME); record('storage', 'made'); toast(tp('Storage is ready.', '儲存搞掂。')); } }), 'lock')}`;
}

function changePage(draw: () => void): TemplateResult {
  return html`${head(tp('Change the password', '改密碼'))}${passField(tp('Password now', '而家嘅密碼'), typed.now, (x) => { typed.now = x; typed.problem = ''; draw(); }, 'current-password')}${twoFields(draw)}
    ${note('info', tp('Backup copies made before keep the password they were made with.', '之前整嘅備份，密碼仲係當時嗰個。'))}
    ${foot(tp('Change it', '改'), () => void work(draw, () => v.newPassword(typed.now, typed.first)).then((ok) => { if (ok) { history.back(); record('storage', 'password changed'); toast(tp('The password is changed.', '改咗密碼。')); } }), 'password')}`;
}

function lockedPage(draw: () => void): TemplateResult {
  const open = (e: Event) => { e.preventDefault(); void work(draw, () => v.openWith(typed.now)); };
  return html`${head(tp('Storage', '儲存'))}
    <div class="phone-hero">${shape('lock')}<h2>${tp('Storage is locked', '儲存鎖咗')}</h2><p>${tp('Type the password once and it stays open on this phone.', '打一次密碼，之後喺呢部電話就一直開住。')}</p></div>
    <form class="phone-form" @submit=${open}>${passField(tp('Password', '密碼'), typed.now, (x) => { typed.now = x; if (typed.problem) { typed.problem = ''; draw(); } }, 'current-password')}
      ${typed.problem ? note('error', typed.problem, 'bad') : nothing}
      <button class="phone-big shine" ?disabled=${typed.busy}>${icon('lock_open')}<span>${typed.busy ? tp('Opening…', '開緊…') : tp('Open', '開')}</span></button></form>
    ${vault.guarded ? big(tp(`Use your ${faceName()}`, `用${faceName()}`), () => void v.openWithFace().then((ok) => { if (!ok) toast(tp('It did not open. Use the password.', '開唔到。用密碼啦。'), { tone: 'error' }); }), { icon: vault.face.kind === 'face' ? 'face' : 'fingerprint', tonal: true }) : nothing}`;
}

function brokenPage(draw: () => void): TemplateResult {
  return html`${head(tp('Storage', '儲存'))}
    ${note('error', tp('The key of this Storage cannot be read, and neither can its copy, so the files here cannot be opened. Nothing was deleted.', '呢個儲存嘅鎖匙同佢嘅副本都讀唔到，所以啲檔案開唔到。乜都冇刪。'), 'bad')}
    ${note('restore', tp('If you have a backup copy: delete this Storage, then bring the copy back.', '如果有備份：刪咗呢個儲存，再攞返份備份。'))}
    ${big(tp('Delete this Storage', '刪咗呢個儲存'), () => void wipeAll(draw), { icon: 'delete_forever', tonal: true })}`;
}

// --- The files ---

const search = newSearch();
type Order = 'new' | 'name' | 'size';
let order: Order = 'new';
const ORDER: Record<Order, (a: Item, b: Item) => number> = { new: (a, b) => b.added - a.added, name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }), size: (a, b) => b.size - a.size };
/** Folders made but still empty. A folder is only a name on its files, so these last until the app closes. */
const made = new Set<string>();
const folders = (): string[] => [...new Set([...vault.items.map((i) => i.folder).filter(Boolean), ...made])].sort((a, b) => a.localeCompare(b));

function pick(o: { accept?: string; camera?: boolean; many?: boolean }): Promise<File[]> {
  return v.whilePicking(() => new Promise((resolve) => {
    const i = document.createElement('input');
    i.type = 'file'; i.multiple = !!o.many; i.hidden = true;
    if (o.accept) i.accept = o.accept;
    if (o.camera) i.setAttribute('capture', 'environment');
    document.body.append(i);
    const end = (f: File[]) => { i.remove(); resolve(f); };
    i.onchange = () => end([...(i.files ?? [])]);
    i.oncancel = () => end([]);
    i.click();
  }));
}

async function put(list: File[], folder: string): Promise<void> {
  if (!list.length) return;
  const r = await v.add(list, folder);
  record('storage', `added ${r.added} of ${list.length}`);
  if (r.problem) { sound('error'); toast(r.problem, { tone: 'error', timeout: 12000 }); return; }
  if (r.added) { sound('success'); toast(tp(`${files(r.added)} encrypted. What you chose is still where it was, not encrypted.`, `加密咗 ${files(r.added)}。原本嗰啲仲喺原位，冇加密。`), { timeout: 9000 }); }
}

function addSheet(folder: string, draw: () => void): void {
  actionSheet(tp('Add to Storage', '加落儲存'), [
    { icon: 'upload_file', label: tp('Choose files or photos', '揀檔案或者相'), run: () => void pick({ many: true }).then((f) => put(f, folder)) },
    { icon: 'photo_camera', label: tp('Take a photo', '影相'), run: () => void pick({ accept: 'image/*', camera: true }).then((f) => put(f.map((x) => (/^image\.\w+$/i.test(x.name) ? new File([x], `Photo ${stamp(true)}.${x.name.split('.').at(-1)}`, { type: x.type }) : x)), folder)) },
    ...(folder ? [] : [{ icon: 'create_new_folder', label: tp('Make a folder', '開資料夾'), run: () => void promptText(tp('Name of the folder', '資料夾個名')).then((n) => { const name = n?.trim(); if (name) { made.add(name); location.hash = `${HOME}/folder/${encodeURIComponent(name)}`; } draw(); }) }]),
  ]);
}

function addingCard(): TemplateResult | typeof nothing {
  const a = vault.adding;
  if (!a) return nothing;
  const more = vault.waiting - (a.of - a.index + 1);
  return html`<section class="phone-adding" aria-live="polite"><div class="row"><span class="phone-words"><strong>${tp(`Adding ${a.index} of ${a.of}`, `加緊第 ${a.index} 個，共 ${a.of} 個`)}</strong><small data-user-text>${a.name}</small><small>${size(a.done)} / ${size(a.size)}${more > 0 ? tp(`, ${files(more)} after these`, `，之後仲有 ${files(more)}`) : ''}</small></span>${btn(tp('Stop', '停'), v.stopAdding, { kind: 'text' })}</div>
    ${bar(a.size ? a.done / a.size : 1)}<small>${tp('You can use the rest of the app while this runs.', '佢做緊嘅時候，你可以用程式其他部分。')}</small></section>`;
}

function listPage(folder: string, draw: () => void): TemplateResult {
  const here = search.text ? vault.items : vault.items.filter((i) => i.folder === folder);
  const found = filterBy(search, here, (i) => `${i.name} ${i.folder}`, draw);
  const list = [...found.items].sort(ORDER[order]);
  const inside = folder || search.text ? [] : folders();
  const copied = vault.copied;
  return html`${head(folder || tp('Storage', '儲存'), html`${btn(tp('Lock', '鎖'), () => void v.lockNow().then(() => toast(tp('Locked. The next opening needs the password.', '鎖咗。下次開要打密碼。'))), { kind: 'tonal', icon: 'lock' })}${iconBtn('settings', tp('Storage settings', '儲存設定'), () => { location.hash = `${HOME}/settings`; })}`)}
    ${vault.items.length ? html`<div class="phone-find">${searchBox({ label: tp('Search your files', '搵檔案'), state: search, onChange: draw, id: 'storage-search' })}</div>` : nothing}
    ${addingCard()}
    ${vault.unreadable.length ? note('error', tp(`${files(vault.unreadable.length)} here cannot be read. They were changed or cut off outside the app.`, `有 ${files(vault.unreadable.length)} 讀唔到，喺程式外面俾人改過或者截斷咗。`), 'bad', btn(tp('Delete them', '刪咗佢哋'), () => void dropUnreadable(), { kind: 'text' })) : nothing}
    ${vault.items.length >= 3 && (!copied || vault.items.length > copied.files) && !folder && !search.text ? note('save', copied ? tp(`${files(vault.items.length - copied.files)} more than in your last backup copy.`, `比上次備份多咗 ${files(vault.items.length - copied.files)}。`) : tp('No backup copy yet. If this phone is lost, so are these files.', '仲未有備份。部電話唔見咗，啲檔案就冇咗。'), 'warn', btn(tp('Make one', '整一份'), () => { location.hash = `${HOME}/backup`; }, { kind: 'text' })) : nothing}
    ${inside.length ? html`<h2 class="phone-group">${tp('Folders', '資料夾')}</h2>${rows(inside.map((f): Row => ({ icon: 'folder', title: f, own: true, detail: files(vault.items.filter((i) => i.folder === f).length), href: `${HOME}/folder/${encodeURIComponent(f)}` })))}` : nothing}
    ${list.length ? html`<div class="phone-group row"><h2>${search.text ? tp('Found', '搵到') : tp('Files', '檔案')}</h2>${select(tp('Order', '排序'), order, [['new', tp('Newest first', '新嘅先')], ['name', tp('By name', '跟名')], ['size', tp('Biggest first', '大嘅先')]], (x) => { order = x as Order; draw(); })}</div>
      ${rows(list.map((i): Row => ({ icon: markOf(i), picture: i.picture, title: i.name, own: true, detail: `${size(i.size)}, ${when(i.added)}${search.text && i.folder ? `, ${i.folder}` : ''}`, href: `${HOME}/file/${i.id}`, end: iconBtn('more_vert', tp(`Actions for ${i.name}`, `${i.name} 可以點`), () => fileSheet(i, draw)) })))}`
      : html`<div class="phone-hero small">${shape(search.text ? 'search_off' : 'lock_open')}<h2>${search.text ? tp('No file has that name', '冇檔案叫呢個名') : folder ? tp('This folder is empty', '呢個資料夾係空嘅') : tp('Nothing here yet', '仲未有嘢')}</h2>${search.text ? nothing : html`<p>${tp('Press Add to put your first file in.', '撳「加」放第一個檔案入嚟。')}</p>`}</div>`}
    <button type="button" class="phone-fab shine" @click=${() => addSheet(folder, draw)}>${icon('add')}<span>${tp('Add', '加')}</span></button>`;
}

async function dropUnreadable(): Promise<void> {
  if (!(await confirm(tp('Delete what cannot be read?', '刪咗讀唔到嘅？'), tp('They cannot be opened any more, with or without the password. A backup copy may still have them.', '有冇密碼都開唔返佢哋。備份可能仲有。'), tp('Delete', '刪除')))) return;
  for (const id of [...vault.unreadable]) await v.remove(id);
}

function fileSheet(i: Item, draw: () => void): void {
  actionSheet(i.name, [
    { icon: 'visibility', label: tp('Open', '開'), run: () => { location.hash = `${HOME}/file/${i.id}`; } },
    { icon: 'ios_share', label: tp('Save a copy outside Storage', '喺儲存外面存一份'), run: () => void saveOut(i) },
    { icon: 'drive_file_rename_outline', label: tp('Rename', '改名'), run: () => void rename(i) },
    { icon: 'drive_file_move', label: tp('Move to a folder', '搬去資料夾'), run: () => move(i, draw) },
    { icon: 'delete', label: tp('Delete', '刪除'), bad: true, run: () => void drop(i) },
  ]);
}

async function saveOut(i: Item): Promise<void> {
  try {
    if (await v.whilePicking(() => saveFile(i.name, i.type, storage.contents(i.id)))) toast(tp('Saved. That copy is not encrypted.', '存咗。嗰份冇加密。'), { timeout: 8000 });
  } catch (e) { sound('error'); toast(said(e), { tone: 'error', timeout: 12000 }); }
}
async function rename(i: Item): Promise<void> {
  const name = (await promptText(tp('New name', '新名'), i.name))?.trim();
  if (name && name !== i.name) await v.change(i.id, { name: name.slice(0, 200) }).catch((e) => toast(said(e), { tone: 'error' }));
}
function move(i: Item, draw: () => void): void {
  const go = (folder: string) => { m.close(); void v.change(i.id, { folder }).then(() => { made.delete(folder); toast(folder ? tp(`Moved to ${folder}.`, `搬咗去 ${folder}。`) : tp('Moved out of the folder.', '搬咗出嚟。')); draw(); }, (e) => toast(said(e), { tone: 'error' })); };
  const title = tp('Move to a folder', '搬去資料夾');
  const m = openModal(() => html`<div class="sheet-head"><h2>${title}</h2><button class="plain-btn sheet-close" aria-label=${tp('Close', '閂')} @click=${() => m.close()}>×</button></div>
    ${rows([...(i.folder ? [{ icon: 'home_storage', title: tp('No folder', '唔放資料夾'), on: () => go('') }] : []), ...folders().filter((f) => f !== i.folder).map((f): Row => ({ icon: 'folder', title: f, own: true, on: () => go(f) })),
      { icon: 'create_new_folder', title: tp('A new folder', '新資料夾'), on: () => void promptText(tp('Name of the folder', '資料夾個名')).then((n) => { if (n?.trim()) go(n.trim().slice(0, 100)); }) }])}`, { label: title, className: 'sheet phone-sheet' });
}
async function drop(i: Item): Promise<void> {
  if (!(await confirm(tp(`Delete ${i.name}?`, `刪除 ${i.name}？`), tp('It leaves this phone for good. A backup copy you made still has it.', '佢會永遠離開呢部電話。你整過嘅備份仲會有。'), tp('Delete', '刪除')))) return;
  try { await v.remove(i.id); record('storage', 'deleted a file'); if (location.hash.includes(i.id)) history.back(); } catch (e) { toast(said(e), { tone: 'error' }); }
}

// --- One open file ---

const SHOW_LIMIT = 200e6, TEXT_LIMIT = 2e6;
const shown: { id: string; url?: string; text?: string; problem?: string; part: number } = { id: '', part: 0 };
function closeFile(): void {
  if (!shown.id) return;
  if (shown.url) URL.revokeObjectURL(shown.url);
  Object.assign(shown, { id: '', url: undefined, text: undefined, problem: undefined, part: 0 });
}
const canShow = (i: Item): boolean => (/^text\/|json|xml$/.test(i.type) ? i.size <= TEXT_LIMIT : /^(image|video|audio)\//.test(i.type) && i.size <= SHOW_LIMIT);

async function fetchFile(i: Item, draw: () => void): Promise<void> {
  Object.assign(shown, { id: i.id, url: undefined, text: undefined, problem: undefined, part: 0 });
  try {
    const parts: Uint8Array[] = [];
    let got = 0, told = 0;
    for await (const p of storage.contents(i.id)) {
      if (shown.id !== i.id) return;
      parts.push(p); got += p.length;
      if (Date.now() - told > 200) { told = Date.now(); shown.part = i.size ? got / i.size : 1; draw(); }
    }
    const b = new Blob(parts as BlobPart[], { type: /svg/.test(i.type) ? 'image/svg+xml' : i.type });
    if (shown.id !== i.id) return;
    if (/^(image|video|audio)\//.test(i.type)) shown.url = URL.createObjectURL(b); else shown.text = await b.text();
  } catch (e) { if (shown.id === i.id) shown.problem = said(e); }
  draw();
}

function filePage(id: string, draw: () => void): TemplateResult {
  const i = vault.items.find((x) => x.id === id);
  if (!i) return html`${head(tp('Storage', '儲存'))}${note('info', tp('That file is no longer in Storage.', '呢個檔案已經唔喺儲存。'))}`;
  if (canShow(i) && shown.id !== i.id) queueMicrotask(() => void fetchFile(i, draw));
  const ready = shown.id === i.id;
  const view = (): TemplateResult => {
    if (!canShow(i)) return html`<div class="phone-hero small">${shape(markOf(i))}<p>${tp('This kind of file cannot be shown here. Save a copy to open it in another app.', '呢種檔案呢度睇唔到。存一份出去，用其他程式開。')}</p></div>`;
    if (ready && shown.problem) return note('error', shown.problem, 'bad');
    if (ready && shown.text !== undefined) return html`<pre class="phone-text" data-user-text>${shown.text}</pre>`;
    if (ready && shown.url) return /^image/.test(i.type) ? html`<img class="phone-picture" src=${shown.url} alt=${i.name}>` : /^video/.test(i.type) ? html`<video class="phone-picture" src=${shown.url} controls playsinline></video>` : html`<audio src=${shown.url} controls></audio>`;
    return html`<div class="phone-hero small"><p>${tp('Opening…', '開緊…')}</p>${bar(ready ? shown.part : 0)}</div>`;
  };
  return html`<header class="phone-head"><h1 class="phone-file-name" data-user-text>${i.name}</h1></header><p class="help">${size(i.size)}, ${when(i.changed)}${i.folder ? html`, <span data-user-text>${i.folder}</span>` : nothing}</p>
    <div class="phone-viewer">${view()}</div>
    ${rows([{ icon: 'ios_share', title: tp('Save a copy outside Storage', '喺儲存外面存一份'), detail: tp('That copy is not encrypted', '嗰份冇加密'), on: () => void saveOut(i) }, { icon: 'drive_file_rename_outline', title: tp('Rename', '改名'), on: () => void rename(i) }, { icon: 'drive_file_move', title: tp('Move to a folder', '搬去資料夾'), on: () => move(i, draw) }, { icon: 'delete', title: tp('Delete', '刪除'), bad: true, on: () => void drop(i) }])}`;
}

// --- Settings, backup copies ---

async function wipeAll(draw: () => void): Promise<void> {
  if (!(await superConfirm(tp('Storage and every file in it', '儲存同入面所有檔案'), 'Storage', tp('Delete', '刪除')))) return;
  try { await v.destroy(); record('storage', 'deleted'); location.replace(HOME); toast(tp('Storage is deleted.', '刪咗儲存。')); } catch (e) { toast(said(e), { tone: 'error' }); }
  draw();
}

function settingsPage(draw: () => void): TemplateResult {
  const used = vault.items.reduce((n, i) => n + i.size, 0), copied = vault.copied;
  return html`${head(tp('Storage settings', '儲存設定'))}
    ${note('save', copied ? tp(`Last backup copy: ${when(copied.at)}, ${files(copied.files)}.`, `上次備份：${when(copied.at)}，${files(copied.files)}。`) : tp(`No backup copy yet. If this phone is lost, so ${vault.items.length === 1 ? 'is the 1 file' : `are the ${vault.items.length} files`}.`, `仲未有備份。部電話唔見咗，${files(vault.items.length)}就冇咗。`), copied ? 'plain' : 'warn')}
    <h2 class="phone-group">${tp('Opening', '點開')}</h2>
    <div class="phone-panel">${toggle(tp('Face or fingerprint', '面容或者指紋'), vault.guarded, (on) => void v.setGuard(on).then(() => record('storage', on ? 'face or fingerprint on' : 'face or fingerprint off'), (e) => { toast(said(e), { tone: 'error', timeout: 9000 }); draw(); }), vault.face.available ? tp('Asks when you come back after half a minute away. If you add a face or finger to the phone, the password is needed once.', '離開半分鐘再返嚟就會問。電話加咗新面容或者手指，就要打一次密碼。') : tp('This phone has no face or fingerprint set up.', '呢部電話未設定面容或者指紋。'))}
      <p class="help">${tp('Off: Storage stays open on this phone until you press Lock.', '關：儲存喺呢部電話一直開住，直到你撳「鎖」。')}</p></div>
    ${rows([{ icon: 'password', title: tp('Change the password', '改密碼'), href: `${HOME}/change` }, { icon: 'save', title: tp('Make a backup copy', '整備份'), href: `${HOME}/backup` }, { icon: 'restore', title: tp('Bring back a backup copy', '攞返備份'), href: `${HOME}/restore` }])}
    <h2 class="phone-group">${tp('Space', '空間')}</h2>
    <div class="phone-panel">${bar(used / Math.max(1, used + vault.free))}<p>${tp(`${files(vault.items.length)}, ${size(used)}. This phone has ${size(vault.free)} free.`, `${files(vault.items.length)}，${size(used)}。部電話仲有 ${size(vault.free)}。`)}</p></div>
    ${rows([{ icon: 'delete_forever', title: tp('Delete Storage and all its files', '刪除儲存同所有檔案'), bad: true, on: () => void wipeAll(draw) }])}`;
}

const stamp = (time = false): string => { const d = new Date(), p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}${time ? ` ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}` : ''}`; };
let running: { part: number; stop: AbortController } | null = null;

/** Turns the pieces storage.copyTo writes into the pieces saveFile reads. */
async function* copyPieces(on: (part: number) => void, signal: AbortSignal, done: (i: CopyInfo) => void): AsyncGenerator<Uint8Array> {
  const queue: Uint8Array[] = [];
  let wake = () => {}, room = () => {}, over = false, bad: unknown;
  const all = storage.copyTo({ append: async (d) => { queue.push(d.slice()); wake(); if (queue.length > 4) await new Promise<void>((r) => { room = r; }); } }, (p) => on(p.of ? p.done / p.of : 1), signal)
    .then(done, (e) => { bad = e; }).finally(() => { over = true; wake(); });
  for (;;) {
    const next = queue.shift();
    if (next) { room(); yield next; continue; }
    if (over) break;
    await new Promise<void>((r) => { wake = r; });
  }
  await all;
  if (bad) throw bad;
}

async function backup(draw: () => void): Promise<void> {
  const stop = new AbortController();
  running = { part: 0, stop }; draw();
  let info: CopyInfo | undefined, told = 0;
  try {
    const saved = await v.whilePicking(() => saveFile(`Storage ${stamp()}.mrstorage`, 'application/octet-stream', copyPieces((part) => { if (running && Date.now() - told > 200) { told = Date.now(); running.part = part; draw(); } }, stop.signal, (i) => { info = i; })));
    if (saved && info) { v.copyMade(info.files); record('storage', `backup copy of ${info.files} files`); sound('success'); toast(tp('Backup copy saved. Keep it somewhere other than this phone.', '備份存咗。擺喺呢部電話以外嘅地方。'), { timeout: 9000 }); }
  } catch (e) { if (!stop.signal.aborted) { sound('error'); toast(said(e), { tone: 'error', timeout: 12000 }); } }
  running = null; draw();
}

const runningCard = (label: string): TemplateResult => html`<section class="phone-adding" aria-live="polite"><div class="row"><span class="phone-words"><strong>${label}</strong><small>${Math.round((running?.part ?? 0) * 100)}%</small></span>${btn(tp('Stop', '停'), () => running?.stop.abort(), { kind: 'text' })}</div>${bar(running?.part ?? 0)}</section>`;

function backupPage(draw: () => void): TemplateResult {
  const used = vault.items.reduce((n, i) => n + i.size, 0);
  return html`${head(tp('Backup copy', '備份'))}<p>${tp('One file with everything in Storage, still encrypted. Keep it somewhere other than this phone.', '一個檔案，裝住儲存入面所有嘢，仲係加密嘅。擺喺呢部電話以外嘅地方。')}</p>
    ${rows([{ icon: 'description', title: `Storage ${stamp()}.mrstorage`, detail: `${files(vault.items.length)}, ${size(used)}` }, { icon: 'key', title: tp('Opens with today’s password', '用今日嘅密碼開'), detail: tp('Changing it later does not change this file', '之後改密碼，呢個檔案唔會變') }])}
    <h2 class="phone-group">${tp('When you need it', '幾時用得著')}</h2>
    ${rows([{ icon: 'delete', title: tp('You delete the app: its files go with it', '刪咗個程式，啲檔案就跟住冇') }, { icon: 'smartphone', title: tp('You get a new phone', '換新電話') }, { icon: 'broken_image', title: tp('The phone is lost or broken', '電話唔見咗或者壞咗') }])}
    ${running ? runningCard(tp('Making the copy', '整緊備份')) : big(tp('Make the backup copy', '整備份'), () => void backup(draw), { icon: 'save', off: !vault.items.length, why: tp('Storage is empty.', '儲存係空嘅。'), shine: true })}
    ${vault.items.length ? nothing : html`<p class="phone-why">${tp('Storage is empty.', '儲存係空嘅。')}</p>`}`;
}

const back = { file: null as File | null, password: '', problem: '', ready: null as Awaited<ReturnType<typeof storage.openCopy>> | null };
function forgetCopy(): void { back.ready?.close(); Object.assign(back, { file: null, password: '', problem: '', ready: null }); }

async function checkCopy(draw: () => void): Promise<void> {
  const stop = new AbortController();
  running = { part: 0, stop }; back.problem = ''; draw();
  try { back.ready = await storage.openCopy(fromBlob(back.file!), back.password, (p) => { if (running) { running.part = p.done / p.of; draw(); } }, stop.signal); }
  catch (e) { back.problem = stop.signal.aborted ? '' : said(e); if (back.problem) sound('invalid'); }
  running = null; draw();
}
async function bringBack(draw: () => void): Promise<void> {
  const stop = new AbortController();
  running = { part: 0, stop }; draw();
  try {
    const n = await back.ready!.bringBack((p) => { if (running) { running.part = p.of ? p.done / p.of : 1; draw(); } }, stop.signal);
    running = null; forgetCopy();
    await v.again();
    record('storage', `brought back ${n} files`); sound('success');
    toast(n ? tp(`${files(n)} brought back.`, `攞返 ${files(n)}。`) : tp('Every file of the copy was here already.', '備份入面嘅檔案，呢度全部都有。'), { timeout: 8000 });
    location.replace(HOME);
  } catch (e) { running = null; back.problem = said(e); await v.again(); draw(); }
}

function restorePage(draw: () => void): TemplateResult {
  if (vault.state === 'locked') return html`${lockedPage(draw)}${note('info', tp('Open Storage first; then a backup copy can be added to it.', '開咗儲存先，之後先加得返備份入去。'))}`;
  const f = back.file, info = back.ready?.info;
  return html`${head(tp('Bring back a copy', '攞返備份'))}
    ${f ? rows([{ icon: 'folder_zip', title: f.name, own: true, detail: size(f.size), end: iconBtn('close', tp('Choose another copy', '揀第二份'), () => { forgetCopy(); draw(); }) }])
      : big(tp('Choose the backup copy', '揀份備份'), () => void pick({}).then(([x]) => { if (x) { forgetCopy(); back.file = x; } draw(); }), { icon: 'folder_open', shine: true })}
    ${f && !info ? html`<form class="phone-form" @submit=${(e: Event) => { e.preventDefault(); void checkCopy(draw); }}>${passField(tp('The password of this copy', '呢份備份嘅密碼'), back.password, (x) => { back.password = x; }, 'current-password', tp('The one Storage had when the copy was made', '整備份嗰陣用緊嘅密碼'))}
      ${back.problem ? note('error', back.problem, 'bad') : nothing}${running ? runningCard(tp('Checking the copy', '檢查緊備份')) : html`<button class="phone-big shine">${icon('fact_check')}<span>${tp('Check it', '檢查')}</span></button>`}</form>` : nothing}
    ${info ? html`${note('check_circle', tp(`The copy is whole: ${files(info.files)}, ${size(info.bytes)}.`, `份備份齊全：${files(info.files)}，${size(info.bytes)}。`), 'ok')}
      ${note('info', vault.state === 'none' ? tp('It becomes the Storage of this phone, with the password of the copy.', '佢會變成呢部電話嘅儲存，密碼就係備份嗰個。') : tp('Files you already have are kept. A file with the same name gets a number.', '已經有嘅檔案會留住。同名嘅會加個號碼。'))}
      ${back.problem ? note('error', back.problem, 'bad') : nothing}
      ${running ? runningCard(tp('Bringing the files back', '攞緊返啲檔案')) : big(tp(`Bring back ${files(info.files)}`, `攞返 ${files(info.files)}`), () => void bringBack(draw), { icon: 'restore', shine: true })}` : nothing}`;
}

/** Forgets what was typed or opened as soon as another page is on screen. */
export function leavePage(): void {
  const here = location.hash;
  if (!here.includes(shown.id)) closeFile();
  if (!typed.busy) wipe();
  if (!here.startsWith(`${HOME}/restore`) && !running) forgetCopy();
}
