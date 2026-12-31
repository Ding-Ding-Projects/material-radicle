// Encrypted storage: disks that keep files encrypted on this computer and sync to Radicle in
// parts, and big uploads that the host splits in the background. Built to the boards
// Storage-Create, Storage-Disk and Host-Upload-Split (design/tools/boards/sync-storage.mjs).
//
// Passwords typed here live only in this module's variables until the action is sent, and are
// cleared right after. They are never put in a draft, the history, a toast or the address.
import { nothing, TemplateResult } from 'lit';
import { live } from 'lit/directives/live.js';
import { keyed } from 'lit/directives/keyed.js';
import { tp } from '../../i18n';
import { btn, icon, iconBtn, plain, select, textField, toggle, disabledWhy } from '../../c';
import { canAct, checked, runBridge, WHY_NO_BRIDGE } from '../../bridge';
import { copy, formatTime, toast, superConfirm, record } from '../../ui';
import { newSearch, searchBox, filterBy } from '../../regex/search-box';
import { pageHeader, card, empty } from '../parts';
import { html } from '../../words';
import { strength, guessTime, FACES, COLOURS, MIN_SCORE, MIN_LENGTH } from './strength';
import { bytes, diskFiles, loadFiles, refreshStorage, sendFile, sending, storageAction, storageDisks, storageError, storageLimits, storageUploads, uploadBlocked, Disk, Upload } from './state';

const GB = 1024 ** 3;
const SIZES: [string, string][] = [['0', ''], ['10', '10 GB'], ['50', '50 GB'], ['100', '100 GB'], ['500', '500 GB']];
const form = { name: '', size: '50', letter: '', visibility: 'private' as 'private' | 'public', allow: '', auto: true, showName: false, pw: '', pw2: '', busy: false, error: '' };
const fetchForm = { name: '', master: '', pw: '', busy: false, error: '' };
const unlockPw = new Map<string, string>();
const tabs = new Map<string, 'files' | 'parts'>();
const uploadForm = { name: '', visibility: 'public' as 'public' | 'private', error: '' };
const fileSearch = newSearch();
let asked = false;

const badge = (text: string, tone = 'plain', iconName?: string) => html`<span class="sync-badge" data-tone=${tone}>${iconName && !plain() ? icon(iconName) : nothing}${text}</span>`;
const when = (ms: number | null) => (ms ? formatTime(ms) : tp('never', '未有'));
const refusedHere = () => (!checked() ? tp('Asking the host…', '問緊主機…') : !canAct() ? WHY_NO_BRIDGE : '');

/** A password box that is never saved as a draft and never filled in by the browser for later. */
function passwordBox(label: string, value: string, onInput: (v: string) => void, id: string, auto = 'new-password'): TemplateResult {
  const handler = (e: Event) => onInput((e.target as HTMLInputElement).value);
  if (plain()) return html`<label class="plain-field" data-no-draft><span>${label}</span><input id=${id} type="password" autocomplete=${auto} spellcheck="false" .value=${live(value)} @input=${handler}></label>`;
  return html`<md-outlined-text-field data-no-draft id=${id} type="password" autocomplete=${auto} spellcheck="false" label=${label} .value=${live(value)} @input=${handler}></md-outlined-text-field>`;
}

/** The meter: colour, a face, a word and a guess time. Springy unless motion is off. */
export function meter(pw: string, minimum = MIN_LENGTH): TemplateResult {
  const s = strength(pw);
  const level = pw ? Math.max(1, s.score) : 0;
  const words = [tp('Type a password', '打個密碼'), tp('Very weak', '好弱'), tp('Weak', '弱'), tp('Good', '幾好'), tp('Unbreakable', '堅不可摧')];
  const width = `${level * 25}%`;
  return html`<div class="pw-meter" data-level=${level}>
    <div class="pw-bar" role="meter" aria-label=${tp('Password strength', '密碼強度')} aria-valuemin="0" aria-valuemax="4" aria-valuenow=${level} aria-valuetext=${words[level]}><i class="pw-fill" style="width:${width};background:${COLOURS[level]}"></i></div>
    <div class="pw-say">${plain() ? nothing : keyed(level, html`<span class="pw-face" aria-hidden="true">${FACES[level]}</span>`)}
      <span><strong style="color:${COLOURS[level]}">${words[level]}</strong><span class="help">${pw ? guessTime(s.seconds, tp) : tp(`At least ${minimum} characters. Longer is stronger: a few unrelated words work well.`, `最少 ${minimum} 個字。越長越穩陣：幾個無關嘅字串埋一齊就好好。`)}</span></span></div>
  </div>`;
}

function createProblem(): string {
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(form.name)) return tp('Name the disk with lower-case letters, digits, dots or dashes.', '用細楷字母、數字、點或者橫線改名。');
  if ([...form.pw].length < MIN_LENGTH) return tp(`Use at least ${MIN_LENGTH} characters.`, `最少用 ${MIN_LENGTH} 個字。`);
  if (strength(form.pw).score < MIN_SCORE) return tp('That password is too easy to guess. Make it longer.', '呢個密碼太易估，整長啲。');
  if (form.pw !== form.pw2) return tp('The two passwords are not the same.', '兩次打嘅密碼唔一樣。');
  return '';
}

async function create(update: () => void) {
  const problem = createProblem();
  if (problem) { form.error = problem; update(); return; }
  form.busy = true; form.error = ''; update();
  const allow = form.allow.split(/[\s,]+/).filter(Boolean);
  const { value, error } = await storageAction<Disk>({ op: 'storage-create', name: form.name, size: Number(form.size) * GB, letter: form.letter, visibility: form.visibility, allow, auto: form.auto, showName: form.showName, password: form.pw });
  form.pw = ''; form.pw2 = ''; form.busy = false;
  if (!value) { form.error = error; update(); return; }
  record('storage', `created ${value.name}`);
  toast(tp('The disk is ready and unlocked.', '個磁碟整好咗，已經解鎖。'));
  const name = value.name;
  Object.assign(form, { name: '', letter: '', allow: '', error: '' });
  location.hash = `#/storage/${encodeURIComponent(name)}`;
}

function createPage(update: () => void): TemplateResult {
  const problem = createProblem();
  const why = refusedHere() || problem;
  return html`${pageHeader(tp('New encrypted storage disk', '新加密儲存磁碟'), tp('Files you put in it are encrypted on this computer, then synced to Radicle on their own.', '放入去嘅檔案喺呢部機加密，之後自己同步去 Radicle。'))}
  <div class="storage-split" data-no-draft>
    <div>
      ${card(html`<h2>${tp('Disk', '磁碟')}</h2>
        <div class="row storage-row">${textField(tp('Name', '名'), form.name, (v) => { form.name = v.trim().toLowerCase(); update(); }, { id: 'storage-name', placeholder: 'family-photos' })}
          ${select(tp('Size', '大細'), form.size, SIZES.map(([v, l]) => [v, v === '0' ? tp('Grows as needed', '有需要就變大') : l] as [string, string]), (v) => { form.size = v; update(); }, 'storage-size')}</div>
        ${textField(tp('Mount as', '掛載做'), form.letter, (v) => { form.letter = v.trim().toUpperCase().slice(0, 2); update(); }, { id: 'storage-letter', placeholder: 'R:', supporting: tp('Kept for later. The disk does not show as a drive in File Explorer yet: its files are opened from this page.', '留住遲啲用。個磁碟暫時唔會喺檔案總管度變成磁碟機：檔案喺呢頁開。') })}`, 'storage-card')}
      ${card(html`<h2>${tp('Password', '密碼')}</h2>
        <p class="help">${tp('You choose it. It never leaves this computer and is never written down. If you forget it, the files cannot be opened, by you or anyone.', '你自己揀。佢唔會離開呢部機，亦唔會寫低。唔記得咗就冇人開到啲檔案，包括你。')}</p>
        ${passwordBox(tp('Password', '密碼'), form.pw, (v) => { form.pw = v; form.error = ''; update(); }, 'storage-pw')}
        ${meter(form.pw)}
        ${passwordBox(tp('Password again', '再打一次密碼'), form.pw2, (v) => { form.pw2 = v; form.error = ''; update(); }, 'storage-pw2')}
        ${form.pw2 && form.pw !== form.pw2 ? html`<p class="storage-note" data-tone="bad" role="alert">${icon('error')}${tp('The two passwords are not the same.', '兩次打嘅密碼唔一樣。')}</p>` : nothing}`, 'storage-card')}
    </div>
    <div>
      ${card(html`<h2>${tp('Who can fetch it', '邊個攞得到')}</h2>
        <div role="radiogroup" aria-label=${tp('Who can fetch it', '邊個攞得到')} class="storage-radios">
          ${(['private', 'public'] as const).map((v) => html`<label class="storage-radio"><input type="radio" name="storage-vis" .checked=${form.visibility === v} @change=${() => { form.visibility = v; update(); }}>
            <span><strong>${v === 'private' ? tp('Private', '私人') : tp('Public', '公開')}</strong><span class="help">${v === 'private' ? tp('Made with rad init --private. Never shared with the network; only the people you allow below can fetch it.', '用 rad init --private 開。唔會分享俾網絡；只有下面准許嘅人先攞得到。') : tp('Anyone on Radicle can fetch the encrypted parts. Without the password they are noise.', 'Radicle 上面任何人都攞得到加密咗嘅部分。冇密碼就只係雜訊。')}</span></span></label>`)}
        </div>
        ${form.visibility === 'private' ? textField(tp('Allowed people (did:key ids, one per line)', '准許嘅人（did:key id，一行一個）'), form.allow, (v) => { form.allow = v; }, { multiline: true, rows: 3, id: 'storage-allow' }) : nothing}
        ${toggle(tp('Show the disk name on Radicle', '喺 Radicle 顯示磁碟名'), form.showName, (v) => { form.showName = v; update(); }, tp('Off: the repositories get a neutral name, so the name you typed stays on this computer.', '關：啲倉庫會用一個普通名，你打嘅名只會留喺呢部機。'))}`, 'storage-card')}
      ${card(html`<h2>${tp('Sync', '同步')}</h2>
        ${toggle(tp('Sync to Radicle by itself', '自動同步去 Radicle'), form.auto, (v) => { form.auto = v; update(); }, tp('After a change, once the disk has not been used for a minute. A sync that stops carries on part by part.', '有改動之後，磁碟一分鐘冇用就同步。斷咗會一部分一部分咁繼續。'))}
        <dl class="storage-facts"><dt>${tp('Part size', '每部分大細')}</dt><dd>${bytes(storageLimits()?.partSize ?? 480 * 1024 ** 2)}, ${tp(`under the ${bytes(storageLimits()?.fetchLimit ?? 500 * 1024 ** 2)} one fetch takes`, `細過一次攞嘅上限 ${bytes(storageLimits()?.fetchLimit ?? 500 * 1024 ** 2)}`)}</dd>
          <dt>${tp('Master repository', '主倉庫')}</dt><dd>${tp('Lists the parts. Its list is encrypted too, so names and sizes of files stay hidden.', '列出所有部分。張清單都係加密，所以檔名同大細都睇唔到。')}</dd>
          <dt>${tp('Encryption', '加密')}</dt><dd>${tp('AES-256-GCM in 1 MB chunks, key from your password with PBKDF2-SHA256, 600000 rounds. The same format as Material File Encryptor.', 'AES-256-GCM，每塊 1 MB，密匙由你嘅密碼用 PBKDF2-SHA256 計 600000 次。同 Material File Encryptor 一樣嘅格式。')}</dd></dl>`, 'storage-card')}
      ${form.error ? html`<p class="storage-note" data-tone="bad" role="alert">${icon('error')}${form.error}</p>` : nothing}
      <div class="row storage-end">${btn(tp('Cancel', '取消'), () => { form.pw = ''; form.pw2 = ''; location.hash = '#/storage'; }, { kind: 'text' })}
        ${btn(form.busy ? tp('Making the key…', '整緊密匙…') : tp('Create the disk', '整磁碟'), () => void create(update), { icon: 'lock', disabled: !!why || form.busy, why: why || undefined, id: 'storage-create' })}</div>
    </div>
  </div>`;
}

async function doImport(update: () => void) {
  fetchForm.busy = true; fetchForm.error = ''; update();
  const { value, error } = await storageAction<Disk>({ op: 'storage-import', name: fetchForm.name, master: fetchForm.master.trim(), password: fetchForm.pw });
  fetchForm.pw = ''; fetchForm.busy = false;
  if (!value) { fetchForm.error = error; update(); return; }
  location.hash = `#/storage/${encodeURIComponent(value.name)}`;
}

function fetchPage(update: () => void): TemplateResult {
  const why = refusedHere() || (!/^rad:z\w{20,}$/.test(fetchForm.master.trim()) ? tp('Paste the master repository id, rad:z…', '貼上主倉庫 id，rad:z…') : !fetchForm.name ? tp('Give the copy a name.', '幫個副本改個名。') : !fetchForm.pw ? tp('Type the password.', '打密碼。') : '');
  return html`${pageHeader(tp('Get a disk from another computer', '由另一部機攞磁碟'), tp('Fetch the master repository and its parts, check every part, then open it with the password. The copy here is read only.', '攞主倉庫同埋所有部分，逐部分檢查，再用密碼打開。呢度個副本淨係睇得。'))}
    ${card(html`<div class="storage-form" data-no-draft>
      ${textField(tp('Master repository id', '主倉庫 id'), fetchForm.master, (v) => { fetchForm.master = v; update(); }, { id: 'storage-master', placeholder: 'rad:z…' })}
      ${textField(tp('Name on this computer', '喺呢部機嘅名'), fetchForm.name, (v) => { fetchForm.name = v.trim().toLowerCase(); update(); }, { id: 'storage-fetch-name' })}
      ${passwordBox(tp('Password', '密碼'), fetchForm.pw, (v) => { fetchForm.pw = v; update(); }, 'storage-fetch-pw', 'off')}
      ${fetchForm.error ? html`<p class="storage-note" data-tone="bad" role="alert">${icon('error')}${fetchForm.error}</p>` : nothing}
      <div class="row">${btn(fetchForm.busy ? tp('Fetching and checking…', '攞緊同檢查緊…') : tp('Fetch and open', '攞同打開'), () => void doImport(update), { icon: 'download', disabled: !!why || fetchForm.busy, why: why || undefined })}</div></div>`, 'storage-card')}`;
}

function progressBar(value: number, max: number, label: string): TemplateResult {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 100;
  return html`<div class="storage-progress" role="progressbar" aria-label=${label} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${pct}><i class="storage-fill" style="width:${pct}%"></i></div>`;
}

const STEP = (u: Upload): string => {
  const p = u.progress;
  if (u.state === 'receiving') return tp('Uploading', '上載緊');
  if (u.state === 'received') return u.kind === 'disk' ? tp('Waiting for the disk to be unlocked', '等緊個磁碟解鎖') : tp('Waiting to be split', '等緊拆開');
  if (u.state === 'cutting') return p?.of ? tp(`Splitting: part ${(p.index ?? 0) + 1} of ${p.of}`, `拆緊：第 ${(p.index ?? 0) + 1} 部分，共 ${p.of}`) : tp('Splitting', '拆緊');
  if (u.state === 'sending') return p?.step === 'announce' ? tp('Telling the network', '話俾網絡知') : p?.step === 'master' ? tp('Writing the master repository', '寫緊主倉庫') : p?.of ? tp(`Making part repository ${(p.index ?? 0) + 1} of ${p.of}`, `開緊第 ${(p.index ?? 0) + 1} 個部分倉庫，共 ${p.of}`) : tp('Sending', '傳緊');
  return tp('Done', '完成');
};

function uploadRow(u: Upload): TemplateResult {
  const live = sending.get(u.id);
  const got = live?.sent ?? u.received;
  const toneOf = u.state === 'done' ? 'ok' : u.error ? 'warn' : 'open';
  return html`<li class="storage-upload">
    ${icon(u.kind === 'disk' ? 'lock' : u.state === 'done' ? 'hub' : 'call_split')}
    <div class="grow"><strong data-user-text>${u.name}</strong>
      ${progressBar(u.state === 'receiving' ? got : u.state === 'done' ? 1 : (u.progress?.index ?? 0) + 0.5, u.state === 'receiving' ? u.size : u.state === 'done' ? 1 : u.progress?.of ?? 1, STEP(u))}
      <span class="help">${u.state === 'receiving' ? tp(`${bytes(got)} of ${bytes(u.size)}`, `${bytes(got)}／${bytes(u.size)}`) : STEP(u)}${u.target.name ? html` · <code>${u.target.name}</code>` : nothing}${u.target.disk ? html` · ${u.target.disk}/${u.target.path}` : nothing}</span>
      ${u.resumed ? html`<span class="help">${tp('The host restarted and carried on from its journal. Nothing was sent twice.', '主機重新開過，跟住佢嘅紀錄繼續。冇嘢傳咗兩次。')}</span>` : nothing}
      ${u.state === 'receiving' && !live ? html`<span class="help">${tp('Paused. Pick the same file again to continue from here.', '暫停咗。再揀同一個檔就由呢度繼續。')}</span>` : nothing}
      ${u.error ? html`<span class="storage-note" data-tone="warn">${u.error}</span>` : nothing}
      ${u.master ? html`<span class="help">${tp('Master', '主倉庫')}: <code>${u.master}</code> ${iconBtn('content_copy', tp('Copy the master repository id', '複製主倉庫 id'), () => copy(u.master!))}</span>` : nothing}</div>
    ${badge(u.state === 'done' ? tp('Done', '完成') : u.state === 'receiving' ? tp('Uploading', '上載緊') : tp('In the background', '喺背後做緊'), toneOf, u.state === 'done' ? 'check' : undefined)}
    ${u.state !== 'done' ? iconBtn('close', tp(`Stop and remove ${u.name}`, `停止同移除 ${u.name}`), async () => { if (await superConfirm(tp(`Stop the upload of ${u.name} and remove what the host has of it. Repositories already made stay.`, `停止上載 ${u.name}，刪走主機已經收到嘅部分。已經開咗嘅倉庫會留低。`), u.name, tp('Stop', '停止'))) { const r = await runBridge({ op: 'upload-cancel', id: u.id }); if (!r.ok) toast(r.error ?? '', { tone: 'error' }); await refreshStorage(); } }) : nothing}
  </li>`;
}

async function pickBig(e: Event, update: () => void) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const name = uploadForm.name || file.name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+/, '').slice(0, 90) || 'upload';
  uploadForm.error = '';
  update();
  const err = await sendFile(file, { kind: 'split', name, visibility: uploadForm.visibility });
  if (err) { uploadForm.error = err; toast(err, { tone: 'error' }); }
  update();
}

function uploadPage(update: () => void): TemplateResult {
  const l = storageLimits();
  const list = storageUploads().filter((u) => u.kind === 'split');
  const why = refusedHere() || uploadBlocked();
  return html`${pageHeader(tp('Big files on this host', '主機上嘅大檔案'), tp(`Files over ${bytes(l?.fetchLimit ?? 500 * 1024 ** 2)} are split by the host in the background. You can close this page.`, `大過 ${bytes(l?.fetchLimit ?? 500 * 1024 ** 2)} 嘅檔案主機會喺背後拆開。你可以閂咗呢頁。`))}
    ${card(html`<h2>${tp('Upload a file', '上載檔案')}</h2>
      <div class="row storage-row" data-no-draft>${textField(tp('Repository name', '倉庫名'), uploadForm.name, (v) => { uploadForm.name = v.trim(); }, { id: 'storage-upload-name', placeholder: 'demo-garden.big', supporting: tp('Empty: made from the file name. Parts are called name.part-1 and so on.', '留空：用檔名。部分會叫 名.part-1 咁樣。') })}
        ${select(tp('Who can fetch it', '邊個攞得到'), uploadForm.visibility, [['public', tp('Public', '公開')], ['private', tp('Private', '私人')]], (v) => { uploadForm.visibility = v as 'public' | 'private'; update(); }, 'storage-upload-vis')}</div>
      <label class="file-btn ${why ? 'disabled' : ''}">${icon('upload_file')}${tp('Choose a file', '揀檔案')}<input type="file" ?disabled=${!!why} @change=${(e: Event) => void pickBig(e, update)}></label>
      ${why ? disabledWhy(why) : nothing}
      ${uploadForm.error ? html`<p class="storage-note" data-tone="bad" role="alert">${uploadForm.error}</p>` : nothing}`, 'storage-card')}
    ${card(html`<h2>${tp('Working', '做緊')}</h2>${list.length ? html`<ul class="storage-uploads">${list.map(uploadRow)}</ul>` : empty(tp('No big uploads yet.', '仲未有大檔案上載。'), 'upload_file')}`, 'storage-card')}
    <div class="storage-cols">
      ${card(html`<h2>${tp('How it is stored', '點樣儲存')}</h2><dl class="storage-facts">
        <dt>${tp('Master', '主倉庫')}</dt><dd>${tp('One repository with the list of parts, their sizes and SHA-256', '一個倉庫，有部分清單、大細同 SHA-256')}</dd>
        <dt>${tp('Parts', '部分')}</dt><dd>${tp(`Each under ${bytes(l?.partSize ?? 480 * 1024 ** 2)}`, `每部分細過 ${bytes(l?.partSize ?? 480 * 1024 ** 2)}`)}</dd>
        <dt>${tp('Checked', '檢查')}</dt><dd>${tp('SHA-256 of every part, before joining', '合埋之前檢查每部分嘅 SHA-256')}</dd></dl>`, 'storage-card')}
      ${card(html`<h2>${tp('Limits on this host', '呢部主機嘅限制')}</h2><dl class="storage-facts">
        <dt>${tp('One fetch', '一次攞')}</dt><dd>${bytes(l?.fetchLimit)}</dd>
        <dt>${tp('Upload at once', '一次上載')}</dt><dd>${bytes(l?.maxUpload)}</dd>
        <dt>${tp('Free space', '剩餘空間')}</dt><dd>${l?.free === null ? tp('Not known', '唔知') : bytes(l?.free)}</dd></dl>`, 'storage-card')}
    </div>`;
}

async function unlock(d: Disk, update: () => void) {
  const pw = unlockPw.get(d.name) ?? '';
  unlockPw.delete(d.name);
  const { error } = await storageAction({ op: 'storage-unlock', name: d.name, password: pw });
  if (error) toast(error, { tone: 'error' });
  else { await loadFiles(d.name); }
  update();
}

async function addFiles(d: Disk, e: Event, update: () => void) {
  const input = e.target as HTMLInputElement;
  const list = [...(input.files ?? [])];
  input.value = '';
  for (const f of list) {
    const err = await sendFile(f, { kind: 'disk', disk: d.name, path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name });
    if (err) { toast(err, { tone: 'error' }); break; }
  }
  await loadFiles(d.name);
  update();
}

async function download(d: Disk, path: string) {
  const { value, error } = await storageAction<{ url: string; name: string }>({ op: 'storage-download', name: d.name, path });
  if (!value) { toast(error, { tone: 'error' }); return; }
  const { apiBase } = await import('../../api');
  const a = document.createElement('a');
  a.href = `${apiBase()}${value.url}`; a.download = value.name; a.rel = 'noopener';
  document.body.append(a); a.click(); a.remove();
}

function diskPage(name: string, update: () => void): TemplateResult {
  const d = storageDisks()?.find((x) => x.name === name);
  if (!d) return storageDisks() ? html`${pageHeader(tp('No such disk', '冇呢個磁碟'))}${empty(tp('There is no disk with that name on this computer.', '呢部機冇呢個名嘅磁碟。'), 'storage', btn(tp('All disks', '所有磁碟'), () => { location.hash = '#/storage'; }, { kind: 'tonal' }))}` : html`<p class="help">${tp('Asking the host…', '問緊主機…')}</p>`;
  const tab = tabs.get(name) ?? 'files';
  const fs = d.locked ? null : diskFiles(name);
  if (!d.locked && !fs) void loadFiles(name);
  const sub = tp(`${d.visibility === 'private' ? 'Private' : 'Public'}, ${bytes(d.used)}${d.size ? ` of ${bytes(d.size)}` : ''}.${d.readOnly ? ' A read-only copy from another computer.' : ''}`, `${d.visibility === 'private' ? '私人' : '公開'}，${bytes(d.used)}${d.size ? `／${bytes(d.size)}` : ''}。${d.readOnly ? '由另一部機嚟嘅唯讀副本。' : ''}`);
  const syncWhy = refusedHere() || (d.locked ? tp('Unlock the disk first: the encrypted list of parts is made with its key.', '要先解鎖：加密嘅部分清單要用佢嘅密匙整。') : d.readOnly ? tp('Only the computer that made this disk can send changes.', '只有整呢個磁碟嗰部機先可以傳改動。') : d.sync ? tp('A sync is running.', '同步緊。') : '');
  const found = fs ? filterBy(fileSearch, fs, (f) => f.path, update) : null;
  return html`${pageHeader(d.name, sub, html`${d.locked ? nothing : btn(tp('Lock now', '即刻鎖'), async () => { const r = await storageAction<{ later: boolean }>({ op: 'storage-lock', name: d.name }); if (r.value?.later) toast(tp('It locks when the running sync finishes.', '同步完就會鎖。')); update(); }, { kind: 'tonal', icon: 'lock' })}
      ${btn(tp('Sync now', '即刻同步'), async () => { const r = await storageAction({ op: 'storage-sync', name: d.name }); if (r.error) toast(r.error, { tone: 'error' }); }, { icon: 'sync', disabled: !!syncWhy, why: syncWhy || undefined })}`)}
    <p class="storage-note" data-tone="plain">${icon('info')}${tp('Not mounted as a drive: no drive letter shows in File Explorer yet. Add, open and remove files on this page.', '冇掛載做磁碟機：檔案總管暫時唔會見到磁碟機代號。喺呢頁加、開同刪檔案。')}${d.letter ? tp(` Kept for later: ${d.letter}`, ` 留住遲啲用：${d.letter}`) : ''}</p>
    <div class="row storage-chips" role="tablist">${(['files', 'parts'] as const).map((t) => html`<button role="tab" class="storage-chip" aria-selected=${String(tab === t)} @click=${() => { tabs.set(name, t); update(); }}>${icon(t === 'files' ? 'folder' : 'call_split')}${t === 'files' ? tp('Files', '檔案') : tp('Parts on Radicle', 'Radicle 上嘅部分')}</button>`)}</div>
    ${d.locked ? card(html`<p class="storage-note" data-tone="plain">${icon('lock')}${tp('Locked. The files are not readable on this computer until you type the password.', '鎖咗。打密碼之前呢部機讀唔到啲檔案。')}</p>
      <form class="row storage-row" data-no-draft @submit=${(e: Event) => { e.preventDefault(); void unlock(d, update); }}>${passwordBox(tp('Password', '密碼'), unlockPw.get(d.name) ?? '', (v) => { unlockPw.set(d.name, v); }, `storage-unlock-${d.name}`, 'current-password')}
        ${btn(tp('Unlock', '解鎖'), () => void unlock(d, update), { icon: 'lock_open', disabled: !!refusedHere(), why: refusedHere() || undefined })}</form>`, 'storage-card') : nothing}
    ${tab === 'files' && !d.locked ? card(html`<div class="sync-head"><h2>${tp('Files', '檔案')}</h2><span class="help">${tp(`${fs?.length ?? 0} items`, `${fs?.length ?? 0} 項`)}</span></div>
      ${searchBox({ label: tp('Search files', '搜尋檔案'), state: fileSearch, onChange: update })}
      ${d.readOnly ? nothing : html`<label class="file-btn">${icon('note_add')}${tp('Add files', '加檔案')}<input type="file" multiple @change=${(e: Event) => void addFiles(d, e, update)}></label>`}
      ${[...sending.values()].map((s) => html`<div class="storage-sending"><span data-user-text>${s.name}</span>${progressBar(s.sent, s.size, tp('Encrypting and adding', '加密緊同加緊'))}<span class="help">${bytes(s.sent)} / ${bytes(s.size)}</span></div>`)}
      ${found?.items.length ? html`<table class="storage-table"><thead><tr><th>${tp('Name', '名')}</th><th>${tp('Size', '大細')}</th><th>${tp('Changed', '改動')}</th><th><span class="sr-only">${tp('Actions', '動作')}</span></th></tr></thead>
        <tbody>${found.items.map((f) => html`<tr><td data-user-text>${f.path}</td><td>${bytes(f.size)}</td><td>${formatTime(f.modified)}</td>
          <td class="storage-actions">${iconBtn('download', tp(`Download ${f.path}`, `下載 ${f.path}`), () => void download(d, f.path))}
            ${d.readOnly ? nothing : iconBtn('delete', tp(`Remove ${f.path}`, `刪除 ${f.path}`), async () => { if (await superConfirm(tp(`Remove ${f.path} from the disk. It goes from the next sync on.`, `由磁碟刪除 ${f.path}。下次同步之後就冇。`), f.path.split('/').pop() ?? f.path, tp('Remove', '刪除'))) { const r = await storageAction({ op: 'storage-remove-file', name: d.name, path: f.path }); if (r.error) toast(r.error, { tone: 'error' }); await loadFiles(d.name); } })}</td></tr>`)}</tbody></table>`
        : empty(fs?.length ? tp('No file matches.', '冇檔案符合。') : tp('The disk is empty. Add files above.', '磁碟係空嘅。喺上面加檔案。'), 'folder_open')}`, 'storage-card') : nothing}
    ${tab === 'parts' ? card(html`<h2>${tp('Parts on Radicle', 'Radicle 上嘅部分')}</h2>
      <p class="help">${tp('Each part is encrypted with your password. The master repository lists the parts and how they join. Its list is encrypted too: without the password only the number of parts and their ids show.', '每部分都用你嘅密碼加密。主倉庫列出部分同點樣合埋。張清單都加密咗：冇密碼淨係睇到有幾多部分同佢哋嘅 id。')}</p>
      ${d.parts.length || d.master ? html`<table class="storage-table"><thead><tr><th>${tp('Repository', '倉庫')}</th><th>${tp('What', '乜嘢')}</th><th>${tp('Size', '大細')}</th></tr></thead><tbody>
        ${d.master ? html`<tr><td><code>${d.master}</code></td><td>${tp('Master', '主倉庫')}</td><td>—</td></tr>` : nothing}
        ${d.parts.map((p) => html`<tr><td><code>${p.rid}</code></td><td>${tp(`Encrypted part ${p.index + 1}`, `加密部分 ${p.index + 1}`)}</td><td>${bytes(p.size)}</td></tr>`)}</tbody></table>` : empty(tp('Not synced yet.', '仲未同步。'), 'cloud_off')}`, 'storage-card') : nothing}
    <div class="storage-cols">
      ${card(html`<h2>${tp('Sync', '同步')}</h2>
        <p class="storage-state">${d.sync ? html`${icon('sync')}<strong>${d.sync.step === 'cut' ? tp(`Cutting part ${(d.sync.index ?? 0) + 1} of ${d.sync.of}`, `切緊第 ${(d.sync.index ?? 0) + 1} 部分，共 ${d.sync.of}`) : d.sync.step === 'part' ? tp(`Sending part ${(d.sync.index ?? 0) + 1} of ${d.sync.of}`, `傳緊第 ${(d.sync.index ?? 0) + 1} 部分，共 ${d.sync.of}`) : d.sync.step === 'master' ? tp('Writing the master', '寫緊主倉庫') : tp('Syncing', '同步緊')}</strong>`
          : d.error ? html`${icon('warning')}<strong>${tp('Stopped', '停咗')}</strong><span class="help">${d.error}</span>`
          : d.dirty ? html`${icon('schedule')}<strong>${tp('Changed since the last sync', '上次同步之後有改動')}</strong>` : html`${icon('check_circle')}<strong>${tp('Up to date', '最新')}</strong><span class="help">${when(d.lastSync)}</span>`}</p>
        ${d.paused ? html`<p class="help">${tp('The last sync stopped part way. The next one carries on from the first part that was not confirmed.', '上次同步做到一半停咗。下次會由第一個未確認嘅部分繼續。')}</p>` : nothing}
        ${d.readOnly ? nothing : toggle(tp('Sync by itself', '自動同步'), d.auto, async (v) => { await storageAction({ op: 'storage-settings', name: d.name, auto: v }); update(); }, tp('Needs the disk unlocked. Picks up after a crash or a closed window, part by part.', '要解咗鎖。當機或者閂咗窗之後會一部分一部分咁繼續。'))}
        ${select(tp('Lock by itself after', '幾耐冇用就自動鎖'), String(d.idleMinutes), [['5', tp('5 minutes', '5 分鐘')], ['15', tp('15 minutes', '15 分鐘')], ['30', tp('30 minutes', '30 分鐘')], ['60', tp('1 hour', '1 個鐘')], ['240', tp('4 hours', '4 個鐘')]], async (v) => { await storageAction({ op: 'storage-settings', name: d.name, idleMinutes: Number(v) }); update(); }, `storage-idle-${d.name}`)}`, 'storage-card')}
      ${card(html`<h2>${tp('Get it on another computer', '喺另一部機攞')}</h2>
        <p class="help">${tp('On the other computer, open Encrypted storage, choose Get a disk from another computer, paste this id and type the password. The parts follow.', '喺另一部機打開「加密儲存」，揀「由另一部機攞磁碟」，貼呢個 id 再打密碼。啲部分會跟住嚟。')}</p>
        ${d.master ? html`<p><code>${d.master}</code> ${iconBtn('content_copy', tp('Copy the master repository id', '複製主倉庫 id'), () => copy(d.master!))}</p>` : html`<p class="help">${tp('Sync once to get its id.', '同步一次就有 id。')}</p>`}
        ${d.visibility === 'private' ? html`<p class="help">${tp(`Private: ${d.allow.length} ${d.allow.length === 1 ? 'person is' : 'people are'} allowed to fetch it.`, `私人：准許咗 ${d.allow.length} 個人攞。`)}</p>` : nothing}`, 'storage-card')}
    </div>
    <div class="row storage-end">${btn(tp('Remove from this computer…', '由呢部機移除…'), async () => { if (await superConfirm(tp(`Remove ${d.name} and its encrypted files from this computer. Its repositories on Radicle stay.`, `由呢部機移除 ${d.name} 同佢嘅加密檔案。Radicle 上嘅倉庫會留低。`), d.name, tp('Remove', '移除'))) { const r = await storageAction({ op: 'storage-delete', name: d.name }); if (r.error) toast(r.error, { tone: 'error' }); else location.hash = '#/storage'; } }, { kind: 'text', icon: 'delete', disabled: !!refusedHere(), why: refusedHere() || undefined })}</div>`;
}

function diskRow(d: Disk): TemplateResult {
  const tone = d.sync ? 'open' : d.error ? 'warn' : d.dirty ? 'plain' : 'ok';
  const state = d.sync ? tp('Syncing', '同步緊') : d.error ? tp('Sync stopped', '同步停咗') : d.dirty ? tp('Not synced yet', '未同步') : tp('Up to date', '最新');
  return html`<li class="storage-disk"><a href="#/storage/${encodeURIComponent(d.name)}">
    ${icon(d.locked ? 'lock' : 'lock_open')}
    <span class="grow"><strong>${d.name}</strong><span class="help">${d.visibility === 'private' ? tp('Private', '私人') : tp('Public', '公開')} · ${bytes(d.used)}${d.size ? ` / ${bytes(d.size)}` : ''} · ${tp(`${d.files} files`, `${d.files} 個檔`)}${d.readOnly ? ` · ${tp('read only', '唯讀')}` : ''}</span></span>
    ${badge(d.locked ? tp('Locked', '鎖咗') : tp('Unlocked', '解咗鎖'), d.locked ? 'plain' : 'warn', d.locked ? 'lock' : 'lock_open')}
    ${badge(state, tone)}</a></li>`;
}

function overview(update: () => void): TemplateResult {
  const list = storageDisks();
  const why = refusedHere();
  const big = storageUploads().filter((u) => u.kind === 'split' && u.state !== 'done');
  return html`${pageHeader(tp('Encrypted storage', '加密儲存'), tp('Disks that keep files encrypted with a password you choose, synced to Radicle in parts under the size one fetch takes.', '用你揀嘅密碼加密檔案嘅磁碟，一部分一部分咁同步去 Radicle，每部分都細過一次攞嘅上限。'),
    html`${btn(tp('Get from another computer', '由另一部機攞'), () => { location.hash = '#/storage/fetch'; }, { kind: 'text', icon: 'download' })}
      ${btn(tp('Big files on this host', '主機上嘅大檔案'), () => { location.hash = '#/storage/upload'; }, { kind: 'tonal', icon: 'call_split' })}
      ${btn(tp('New disk', '新磁碟'), () => { location.hash = '#/storage/new'; }, { important: true, icon: 'add', disabled: !!why, why: why || undefined, id: 'storage-new' })}`)}
    ${storageError() && !list ? html`<p class="storage-note" data-tone="bad">${storageError()}</p>` : nothing}
    ${big.length ? html`<p class="storage-note" data-tone="open">${icon('call_split')}${tp(`${big.length} big ${big.length === 1 ? 'file is' : 'files are'} being split in the background.`, `有 ${big.length} 個大檔案喺背後拆緊。`)} <a href="#/storage/upload">${tp('See progress', '睇進度')}</a></p>` : nothing}
    ${card(list?.length ? html`<ul class="storage-disks">${list.map(diskRow)}</ul>` : empty(list ? tp('No disks yet. Make one with New disk.', '仲未有磁碟。撳「新磁碟」整一個。') : tp('Asking the host…', '問緊主機…'), 'enhanced_encryption'), 'storage-card')}`;
}

/** The Encrypted storage page: #/storage, #/storage/new, #/storage/fetch, #/storage/upload, #/storage/<disk>. */
export function storageView(params: string[], update: () => void): TemplateResult {
  if (!asked) { asked = true; void refreshStorage(); }
  const [first] = params;
  if (first === 'new') return createPage(update);
  if (first === 'fetch') return fetchPage(update);
  if (first === 'upload') return uploadPage(update);
  if (first) return diskPage(first, update);
  return overview(update);
}
/** For tests: forget what was asked. */
export const resetStorageView = () => { asked = false; Object.assign(form, { name: '', pw: '', pw2: '', error: '' }); unlockPw.clear(); };
