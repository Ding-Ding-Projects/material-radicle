// "#/backup": back up and restore everything a host holds that cannot be made again, and a guide
// for reinstalling Windows. The host does the work (server/src/backup.mjs); this page asks for the
// password, shows progress, downloads the file and sends one back to restore it.
import { phone } from '../phone';
import { curious } from '../curious';
import { scheduleCard } from './backup-schedule';
import { nothing, TemplateResult } from 'lit';
import { live } from 'lit/directives/live.js';
import { askBridge, canAct, capabilities, checked, runBridge, WHY_NO_BRIDGE } from '../bridge';
import { btn, plain } from '../c';
import { apiBase } from '../api';
import { tp } from '../i18n';
import { confirm, record, sound, toast } from '../ui';
import { html } from '../words';
import { meter } from './storage/view';
import { strength } from './storage/strength';
import { card, pageHeader } from './parts';

interface Backup { name: string; size: number; made: number }
interface Job { state: 'running' | 'done' | 'failed'; done: number; total: number; error: string | null; name: string }
interface Inspect { made: string; parts: string[]; files: number; bytes: number; replacesOtherKey: boolean }

const PARTS: [string, string, string][] = [
  ['repositories', 'Repositories', '倉庫'],
  ['workingCopies', 'Working copies, with work not yet pushed', '工作副本，連未推送嘅改動'],
  ['storage', 'Encrypted storage disks', '加密儲存磁碟'],
  ['signIn', 'The host’s sign-in (owner account)', '主機登入（擁有人戶口）'],
];
const BACKUP_MINIMUM = 12;
const LAST = 'mr.lastBackup';

const form = { pw: '', pw2: '', parts: new Set(PARTS.map(([k]) => k)), error: '' };
const restore = { outcome: '', file: null as File | null, name: '', pw: '', sent: 0, info: null as Inspect | null, error: '', busy: '' };
let preparing = false;
let job: Job | null = null;
let list: Backup[] | null = null;
let polling: ReturnType<typeof setInterval> | undefined;

const mb = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);
const parse = <T,>(r: { ok: boolean; output: string }): T | null => { try { return r.ok ? JSON.parse(r.output) as T : null; } catch { return null; } };
export const lastBackup = (): number => Number(localStorage.getItem(LAST) ?? 0) || 0;

function passwordBox(label: string, value: string, onInput: (v: string) => void, auto = 'new-password'): TemplateResult {
  const handler = (e: Event) => onInput((e.target as HTMLInputElement).value);
  if (plain()) return html`<label class="plain-field" data-no-draft><span>${label}</span><input type="password" autocomplete=${auto} spellcheck="false" .value=${live(value)} @input=${handler}></label>`;
  return html`<md-outlined-text-field data-no-draft type="password" autocomplete=${auto} spellcheck="false" label=${label} .value=${live(value)} @input=${handler}></md-outlined-text-field>`;
}

async function loadList(update: () => void): Promise<void> {
  const r = await askBridge({ op: 'backup-list' } as never);
  list = parse<Backup[]>(r) ?? [];
  update();
}

function problem(): string {
  if ([...form.pw].length < BACKUP_MINIMUM) return tp('Use at least 12 characters for a backup password.', '備份密碼最少用 12 個字。');
  if (strength(form.pw).score < 3) return tp('That password is too easy to guess. A few unrelated words work well.', '呢個密碼太易估。幾個無關嘅字串埋一齊就好好。');
  if (form.pw !== form.pw2) return tp('The two passwords are not the same.', '兩次打嘅密碼唔一樣。');
  return '';
}

async function makeBackup(update: () => void): Promise<void> {
  if (preparing || job?.state === 'running') return;
  const why = problem();
  if (why) { form.error = why; update(); return; }
  form.error = '';
  preparing = true; update();
  const r = await runBridge({ op: 'backup-make', password: form.pw, parts: [...form.parts] } as never);
  preparing = false;
  form.pw = ''; form.pw2 = '';
  const v = parse<{ name: string; total: number }>(r);
  if (!v) { form.error = r.error ?? r.output; update(); return; }
  job = { state: 'running', done: 0, total: v.total, error: null, name: v.name };
  clearInterval(polling);
  polling = setInterval(async () => {
    const s = parse<Job>(await askBridge({ op: 'backup-status', name: v.name } as never));
    if (s) job = s;
    if (!s || s.state !== 'running') {
      clearInterval(polling);
      if (s?.state === 'done') { localStorage.setItem(LAST, String(Date.now())); record('backup', 'made a backup'); sound('success'); void download(v.name); }
      else sound('error');
      void loadList(update);
    }
    update();
  }, 700);
  update();
}

async function download(name: string): Promise<void> {
  const v = parse<{ url: string; name: string }>(await askBridge({ op: 'backup-download', name } as never));
  if (!v) { toast(tp('The backup could not be downloaded.', '下載唔到個備份。'), { tone: 'error' }); return; }
  const a = document.createElement('a');
  a.href = `${apiBase()}${v.url}`; a.download = v.name; a.rel = 'noopener';
  document.body.append(a); a.click(); a.remove();
}

async function sendFile(update: () => void): Promise<boolean> {
  const f = restore.file!;
  // Never overwrite a saved backup or resume another file merely because its name matches.
  const name = 'restore-' + Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-') + '.mrbackup';
  const PIECE = 4 * 1024 * 1024;
  const d = (globalThis as any).materialRadicle?.bridge as undefined | { run(op: unknown): Promise<{ ok: boolean; output: string; error?: string }> };
  for (let at = 0; at < f.size;) {
    restore.busy = tp(`Sending the backup: ${mb(at)} of ${mb(f.size)}`, `傳緊備份：${mb(at)} / ${mb(f.size)}`); restore.sent = at; update();
    const piece = f.slice(at, at + PIECE);
    let received: number | undefined;
    if (d) {
      const r = await d.run({ op: 'backup-piece', name, offset: at, data: new Uint8Array(await piece.arrayBuffer()) });
      received = parse<{ received: number }>({ ok: true, output: r.output })?.received;
      if (!r.ok && received === undefined) { restore.error = r.error ?? ''; return false; }
    } else {
      const { csrfToken, hostStatus } = await import('../auth');
      if (!csrfToken()) await hostStatus().catch(() => null);
      const res = await fetch(`${apiBase()}/bridge/backup/${encodeURIComponent(name)}?offset=${at}`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream', 'x-csrf-token': csrfToken() }, body: piece });
      const v = await res.json().catch(() => ({})) as { received?: number; error?: string };
      received = v.received;
      if (!res.ok && received === undefined) { restore.error = v.error ?? `The host answered ${res.status}.`; return false; }
    }
    if (received !== at + piece.size) { restore.error = tp('Upload interrupted. Try again.', '上載中斷，請再試。'); return false; }
    at = received;
  }
  const done = await runBridge({ op: 'backup-upload-finish', name } as never);
  if (!done.ok) { restore.error = done.error ?? ''; return false; }
  restore.name = name;
  return true;
}

async function checkRestore(update: () => void): Promise<void> {
  restore.error = ''; restore.info = null;
  if (!restore.file) return;
  if (!restore.name && !(await sendFile(update))) { restore.busy = ''; update(); return; }
  restore.busy = tp('Checking the password and the file', '檢查緊密碼同個檔'); update();
  const r = await runBridge({ op: 'backup-inspect', name: restore.name, password: restore.pw } as never);
  restore.busy = '';
  restore.info = parse<Inspect>(r);
  if (!restore.info) restore.error = r.error ?? '';
  update();
}

async function restoreFromFile(update: () => void, apply: boolean) {
  if (restore.busy || !restore.file || !restore.pw || !canAct()) return;
  restore.outcome = '';
  restore.busy = tp('Preparing recovery…', '準備緊還原…');
  try {
    await checkRestore(update);
    const info = restore.info;
    if (!apply || !info) return;
    if (!info.parts.includes('signIn') || !info.parts.includes('repositories') || !info.parts.includes('workingCopies') || !info.parts.includes('storage')) {
      restore.error = tp('This is a partial backup. Review its contents before restoring.', '呢份備份唔齊全，還原之前請先核對內容。');
      return;
    }
    await doRestore(update, true);
  } catch {
    restore.error = tp('Could not confirm recovery. Check the host before retrying.', '未能確認還原。再試之前請先檢查主機。');
  } finally { restore.busy = ''; update(); }
}

async function doRestore(update: () => void, quick = false): Promise<void> {
  const info = restore.info!;
  restore.busy = tp('Reviewing recovery…', '核對緊備份…');
  update();
  const sure = (quick && !info.replacesOtherKey) || await confirm(
    tp('Restore this backup?', '還原呢個備份？'),
    info.replacesOtherKey
      ? tp('This backup holds a different Radicle key than the one on this host. The host takes on the key in the backup. The one there now is kept as a copy on the host, not deleted.', '呢個備份入面嘅 Radicle 鎖匙同而家主機嗰條唔同。主機會改用備份嘅鎖匙，而家嗰條會留低一份，唔會刪。')
      : tp('The host goes back to what the backup holds. What is there now is kept as a copy on the host, not deleted. The host restarts once.', '主機會變返備份入面嘅樣。而家嘅嘢會留低一份，唔會刪。主機會重新開一次。'),
    tp('Restore', '還原'));
  if (!sure) { restore.busy = ''; update(); return; }
  restore.busy = tp('Restoring. The host checks every file first, then restarts.', '還原緊。主機會先檢查每個檔，再重新開。'); update();
  const r = await runBridge({ op: 'backup-restore', name: restore.name, password: restore.pw, replaceKey: info.replacesOtherKey } as never);
  restore.pw = '';
  restore.busy = '';
  if (!r.ok) { restore.error = r.error ?? ''; sound('error'); update(); return; }
  const result = parse<{ restarting?: boolean; applied?: { kept: string } }>(r);
  if (!result?.restarting && !result?.applied?.kept) {
    restore.error = tp('Could not verify recovery. Check the host.', '未能確認還原，請檢查主機。'); update(); return;
  }
  restore.outcome = result.restarting
    ? tp('Backup checked and staged. Sign in again after the service restarts to verify your files.', '備份已核對同準備好。服務重新啟動之後請再登入，核對檔案。')
    : tp('Files restored. Check your signing key and working copies.', '檔案已還原。請核對鎖匙同工作副本。');
  sound('success');
  record('backup', result.restarting ? 'staged a backup' : 'restored a backup');
  Object.assign(restore, { file: null, name: '', info: null });
  update();
}

function guide(): TemplateResult {
  const remote = Boolean(capabilities().hostUrl);
  return card(html`<h2 class="md-typescale-title-large">${tp('Before you reinstall Windows', '重裝 Windows 之前')}</h2>
    <p>${remote
      ? tp('Your Radicle key and repositories are on the host you are using, not on this computer. Reinstalling Windows here does not touch them. Afterwards, install the app, add the host on the Hosts page and sign in with the host’s user name and password.', '你嘅 Radicle 鎖匙同倉庫喺你用緊嗰部主機，唔係喺呢部電腦。重裝呢部電腦唔會掂到佢哋。之後裝返個程式，喺「主機」頁加返部主機，用主機嘅用戶名同密碼登入就得。')
      : tp('Your Radicle key and repositories are on this computer. Reinstalling Windows deletes them, and a Radicle key cannot be recovered. Make a backup first and keep the file somewhere else than this computer’s drive, such as a USB stick or a cloud folder.', '你嘅 Radicle 鎖匙同倉庫喺呢部電腦。重裝 Windows 會刪晒，而且 Radicle 鎖匙救唔返。請先備份，將個檔放喺呢部電腦以外嘅地方，例如 USB 手指或者雲端資料夾。')}</p>
    <ol class="steps-plain">
      <li>${tp('Make a backup below and download it.', '喺下面備份，再下載。')}</li>
      <li>${tp('Copy the file to a USB stick or a cloud folder.', '將個檔抄去 USB 手指或者雲端資料夾。')}</li>
      <li>${tp('Write down the backup password somewhere safe. Nobody can recover it.', '將備份密碼寫低放好。冇人救得返。')}</li>
      <li>${tp('After the reinstall: install the app, set up the host, then choose Restore on this page.', '重裝之後：裝個程式，開好主機，再喺呢頁撳「還原」。')}</li>
    </ol>`);
}

function backupCard(update: () => void): TemplateResult {
  const running = job?.state === 'running';
  const pct = job && job.total ? Math.round((job.done / job.total) * 100) : 0;
  const last = lastBackup();
  return card(html`<h2 class="md-typescale-title-large">${tp('Back up', '備份')}</h2>
    <p>${last ? tp(`Last backup from this app: ${new Date(last).toLocaleString()}.`, `呢個程式上次備份：${new Date(last).toLocaleString()}。`) : tp('There has never been a backup from this app.', '呢個程式未備份過。')}</p>
    <p class="help">${tp('One file, locked with a password you choose. Your Radicle key is always in it. Never share the file and the password together.', '一個檔，用你揀嘅密碼鎖住。Radicle 鎖匙一定喺入面。唔好將個檔同密碼一齊俾人。')}</p>
    <p class="help">${tp('Export full recovery file includes every section below, even unchecked ones. Back up now uses your selection.', '匯出完整還原檔會包括以下全部項目，包括未揀嘅項目。「而家備份」只會用你揀嘅項目。')}</p>
    <fieldset class="choices"><legend>${tp('Also include', '仲包括')}</legend>
      ${PARTS.map(([k, en, zh]) => html`<label class="plainpick"><input type="checkbox" .checked=${form.parts.has(k)} @change=${(e: Event) => { (e.target as HTMLInputElement).checked ? form.parts.add(k) : form.parts.delete(k); update(); }}> ${tp(en, zh)}</label>`)}
    </fieldset>
    ${passwordBox(tp('Backup password', '備份密碼'), form.pw, (v) => { form.pw = v; update(); })}
    ${meter(form.pw, BACKUP_MINIMUM)}
    ${passwordBox(tp('Type it again', '再打一次'), form.pw2, (v) => { form.pw2 = v; update(); })}
    <p class="help">${tp('A lost backup password cannot be recovered, by anyone.', '唔記得備份密碼，邊個都救唔返。')}</p>
    ${form.error ? html`<p class="error" role="alert">${form.error}</p>` : nothing}
    ${job ? html`<div class="steps-run"><div class="steps-bar ${running ? 'moving' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${pct}><i style="width:${pct}%"></i></div>
      <p class="steps-status">${job.state === 'running' ? tp(`Backing up: ${mb(job.done)} of ${mb(job.total)}`, `備份緊：${mb(job.done)} / ${mb(job.total)}`) : job.state === 'done' ? tp('Backup made. The download started.', '備份好咗，開始下載。') : html`<span class="error">${job.error}</span>`}</p></div>` : nothing}
    ${running ? curious(() => ({ job: 'Backing up', state: job?.state ?? 'running', done: job?.done, total: job?.total, unit: 'bytes', stages: [] })) : nothing}
    <div class="row">${btn(tp('Export full recovery file', '匯出完整還原檔'), () => { form.parts = new Set(PARTS.map(([k]) => k)); update(); void makeBackup(update); }, { icon: 'download', important: true, disabled: preparing || running || !canAct() })}
      ${btn(tp('Back up now', '而家備份'), () => void makeBackup(update), { icon: 'backup', kind: 'tonal', disabled: preparing || running || !canAct(), why: canAct() ? undefined : WHY_NO_BRIDGE })}</div>
    ${list?.length ? html`<h3>${tp('Backups on the host', '主機上嘅備份')}</h3><ul class="plain-list">${list.map((b) => html`<li><span class="grow">${new Date(b.made).toLocaleString()} · ${mb(b.size)}</span>${btn(tp('Download', '下載'), () => void download(b.name), { kind: 'text', icon: 'download' })}</li>`)}</ul>` : nothing}`);
}

function restoreCard(update: () => void): TemplateResult {
  const info = restore.info;
  return card(html`<h2 class="md-typescale-title-large">${tp('Restore', '還原')}</h2>
    <p class="help">${tp('Pick a backup file, type its password, and the host gets back the key and repositories in it.', '揀個備份檔，打埋密碼，主機就會攞返入面嘅鎖匙同倉庫。')}</p>
    <p class="help">${tp('Restore all checks the file, replaces the saved sections and restarts the service. The previous data is retained. A different identity needs confirmation.', '全部還原會檢查備份、取代已備份嘅部分再重啟服務。原有資料會保留。鎖匙唔同就要確認。')}</p>
    ${restore.outcome ? html`<p role="status">${restore.outcome}</p>` : nothing}
    <fieldset ?disabled=${!!restore.busy} style="border:0;padding:0;min-width:0">
    <label class="plainpick"><input type="file" accept=".mrbackup" @change=${(e: Event) => { restore.file = (e.target as HTMLInputElement).files?.[0] ?? null; restore.outcome = ''; restore.name = ''; restore.info = null; restore.error = ''; update(); }}> ${restore.file ? restore.file.name : tp('Choose a backup file', '揀備份檔')}</label>
    ${passwordBox(tp('Backup password', '備份密碼'), restore.pw, (v) => { restore.pw = v; restore.info = null; update(); }, 'current-password')}</fieldset>
    ${restore.busy ? html`<p class="steps-status" role="status">${restore.busy}</p>` : nothing}
    ${restore.error ? html`<p class="error" role="alert">${restore.error}</p>` : nothing}
    ${info ? html`<dl class="facts"><dt>${tp('Made', '整於')}</dt><dd>${new Date(info.made).toLocaleString()}</dd><dt>${tp('Holds', '包括')}</dt><dd>${info.files} ${tp('files', '個檔')}, ${mb(info.bytes)}</dd>
      ${info.replacesOtherKey ? html`<dt>${tp('Key', '鎖匙')}</dt><dd class="error">${tp('Different from the one on this host', '同呢部主機嗰個唔同')}</dd>` : nothing}</dl>` : nothing}
    <div class="row">${btn(tp('Restore all', '全部還原'), () => void restoreFromFile(update, true), { important: true, icon: 'settings_backup_restore', disabled: !restore.file || !restore.pw || !!restore.busy || !canAct() })}
    ${info
      ? btn(tp('Restore', '還原'), () => void doRestore(update), { icon: 'settings_backup_restore', kind: 'tonal', disabled: Boolean(restore.busy) })
      : btn(tp('Check the backup', '檢查備份'), () => void restoreFromFile(update, false), { icon: 'fact_check', disabled: !restore.file || !restore.pw || Boolean(restore.busy) || !canAct(), why: canAct() ? undefined : WHY_NO_BRIDGE })}</div>
    <p class="help">${tp('Use one key on one host at a time. The same key on two running hosts at once makes them disagree about your changes.', '同一條鎖匙一次只喺一部主機用。兩部主機同時用同一條鎖匙會令佢哋對你嘅改動有分歧。')}</p>`);
}

export function backupView(update: () => void): TemplateResult {
  if (list === null && checked() && canAct()) void loadList(update);
  return html`${pageHeader(tp('Backup and restore', '備份同還原'), tp('Keep your Radicle key and repositories safe, and bring them back after a reinstall.', '保住你嘅 Radicle 鎖匙同倉庫，重裝之後攞返。'))}
    ${phone() ? nothing : guide()}${backupCard(update)}${scheduleCard(update)}${restoreCard(update)}`;
}
