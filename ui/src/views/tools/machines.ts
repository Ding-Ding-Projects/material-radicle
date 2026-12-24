// Machine tools: what this computer has, its virtual disk files and its VMware machines. Every
// action runs in the desktop app; a browser explains that and does nothing.
import { TemplateResult, nothing } from 'lit';
import { html } from '../../words';
import { tp } from '../../i18n';
import { btn, icon, iconBtn, textField } from '../../c';
import { confirm } from '../../ui';
import { load, redraw, refresh } from '../../load';
import { pathField } from '../../pathfield';
import { newSearch, searchBox, filterBy } from '../../regex/search-box';
import { installerBuilder } from './installer-builder';
import { newTestMachine } from './new-test-machine';
import { quickPack } from './quick-pack';
import { head, note, panel, seg, tabs } from './parts';

interface Answer<T> { ok: boolean; value?: T; error?: string; errorZh?: string }
const why = (r: { error?: string; errorZh?: string }) => tp(r.error!, r.errorZh ?? r.error!);
interface Host { supported: boolean; windows?: string; vmware?: boolean; virtualbox?: boolean; docker?: 'running' | 'stopped' | 'missing' }
export interface Disk { path: string; kind: 'VHD' | 'VHDX' | 'ISO' | 'unknown'; onDisk: number; size?: number; grows?: boolean; child?: boolean }
export interface Machine { path: string; name: string; system: string; cores: number; memoryMb: number; running: boolean }

const api = () => (globalThis as any).materialRadicle?.machines as { run(request: object): Promise<Answer<unknown>> } | undefined;

async function ask<T>(request: object): Promise<T> {
  const r = await api()!.run(request) as Answer<T>;
  if (!r.ok) throw new Error(why(r));
  return r.value as T;
}

let busy = '';
let said: { tone: 'ok' | 'bad'; text: string } | undefined;
let lastTab = '';

/** Runs one action, keeps the buttons still meanwhile, and says how it went. */
async function act<T>(what: string, request: object, done: (value: T) => string | { bad: string }): Promise<void> {
  if (busy) return;
  busy = what; said = undefined; redraw();
  try {
    const r = done(await ask<T>(request));
    said = typeof r === 'string' ? { tone: 'ok', text: r } : { tone: 'bad', text: r.bad };
  } catch (e) { said = { tone: 'bad', text: (e as Error).message }; }
  busy = '';
  refresh('machines:', true);
}

/** Disk sizes count in 1024s, the way the size was chosen and Windows shows it. */
const size = (n: number) => n >= 1024 ** 3 ? `${+(n / 1024 ** 3).toFixed(1)} GB` : n >= 1024 ** 2 ? `${Math.round(n / 1024 ** 2)} MB` : `${Math.ceil(n / 1024)} KB`;
const fileName = (p: string) => p.split(/[\\/]/).pop()!;
const state = () => html`<div class="m-said">${busy ? html`<p class="m-busy" role="status" aria-busy="true">${busy}</p>` : nothing}${said ? note(said.tone, said.text) : nothing}</div>`;

/* Overview */

function line(good: boolean | undefined, title: string, detail: string): TemplateResult {
  return html`<li class="m-line">${icon(good ? 'check_circle' : good === false ? 'warning' : 'remove_circle')}<span class="t-grow"><strong>${title}</strong><span class="muted">${detail}</span></span></li>`;
}

function overview(): TemplateResult {
  return html`<div class="t-split">
    ${panel(tp('Tools', '工具'), html`<ul class="t-list">
      <li><a href="#/tools/machines/disks">${icon('hard_drive')}<span class="t-grow"><strong>${tp('Virtual disks', '虛擬磁碟')}</strong><span class="muted">${tp('See VHD, VHDX and ISO files, make a new VHD, attach and detach', '睇 VHD、VHDX 同 ISO 檔，整個新 VHD，掛載同卸載')}</span></span>${icon('chevron_right')}</a></li>
      <li><a href="#/tools/machines/vms">${icon('desktop_windows')}<span class="t-grow"><strong>${tp('Test machines', '測試機')}</strong><span class="muted">${tp('Make a new Windows one, and start, stop and snapshot the VMware machines on this computer', '整部新嘅 Windows 機，同埋開、熄、影快照：呢部機嘅 VMware 虛擬機')}</span></span>${icon('chevron_right')}</a></li>
      <li><a href="#/tools/machines/pack">${icon('inventory_2')}<span class="t-grow"><strong>${tp('Quick pack', '快速打包')}</strong><span class="muted">${tp('Turn a folder into one zip or exe, with secrets left out', '將一個資料夾變做一個 zip 或者 exe，秘密唔放入去')}</span></span>${icon('chevron_right')}</a></li>
      <li><a href="#/tools/machines/installer">${icon('deployed_code')}<span class="t-grow"><strong>${tp('Installer builder', '安裝程式製作')}</strong><span class="muted">${tp('Turn a folder with a program into one setup exe', '將放程式嘅資料夾變做一個安裝 exe')}</span></span>${icon('chevron_right')}</a></li>
    </ul>`)}
    ${load<Host>('machines:check', () => ask({ op: 'check' }), (h) => panel(tp('This computer', '呢部機'), !h.supported ? html`<p class="t-pad">${tp('These tools work on Windows only.', '呢啲工具淨係 Windows 用得。')}</p>` : html`<ul class="t-list">
      ${line(true, 'Windows', h.windows!)}
      ${line(h.vmware, 'VMware Workstation', h.vmware ? tp('Found', '搵到') : tp('Not installed. Test machines need it; get it from the VMware website.', '未裝。測試機要靠佢，去 VMware 網站攞。'))}
      ${line(h.virtualbox || undefined, 'VirtualBox', h.virtualbox ? tp('Found. It is not driven from here yet.', '搵到。呢度暫時未識指揮佢。') : tp('Not installed. Not needed.', '未裝，唔使裝住。'))}
      ${line(h.docker === 'running', 'Docker', h.docker === 'running' ? tp('Running', '行緊') : h.docker === 'stopped' ? tp('Installed, not running', '裝咗，但未開') : tp('Not installed', '未裝'))}
    </ul>`, btn(tp('Check again', '再查一次'), () => refresh('machines:check'), { kind: 'text', icon: 'refresh' })))}
  </div>`;
}

/* Virtual disks */

let folder = '';
let shown = '';
let picked = '';
let newName = 'disk';
let newGb = '40';
let newType = 'grows';
let change = 'grow';
let asName = '';
let asGb = '';
let asKind = 'vhdx';
let changing = '';
const diskSearch = newSearch();

const kindText = (d: Disk) => d.kind === 'unknown' ? tp('Not readable', '讀唔到') : d.kind === 'ISO' ? 'ISO' : `${d.kind}, ${d.grows === false ? tp('full size', '固定大小') : tp('grows', '自動增大')}`;

function create(): void {
  const into = folder.trim();
  const fixed = newType === 'fixed';
  void act<Disk>(fixed ? tp('Answer the Windows prompt to continue', '請喺 Windows 彈出嘅框度答佢') : tp('Making the disk', '整緊個磁碟'), { op: 'disk-create', folder: into, name: newName, gigabytes: Number(newGb), fixed }, (d) => {
    picked = d.path; shown = into;
    return tp(`${fileName(d.path)} is ready. It has no partitions yet.`, `${fileName(d.path)} 整好喇，不過仲未分區。`);
  });
}

function setAttach(d: Disk, on: boolean): void {
  void act<{ ok: boolean; error?: string; errorZh?: string }>(d.kind === 'ISO' ? tp('Working', '做緊') : tp('Answer the Windows prompt to continue', '請喺 Windows 彈出嘅框度答佢'), { op: on ? 'disk-attach' : 'disk-detach', path: d.path }, (r) => r.ok
    ? on ? tp(`${fileName(d.path)} is attached.`, `${fileName(d.path)} 掛載咗。`) : tp(`${fileName(d.path)} is detached.`, `${fileName(d.path)} 卸載咗。`)
    : { bad: why(r) });
}

/* Grow, convert and compact: each one writes a new file beside the disk and leaves the disk as it is. */

const KINDS_TO: [string, string, string, boolean][] = [['vhdx', 'vhdx', 'VHDX', false], ['vhdx-full', 'vhdx', 'VHDX', true], ['vhd', 'vhd', 'VHD', false], ['vhd-full', 'vhd', 'VHD', true]];

function changes(d: Disk): TemplateResult {
  if (changing !== d.path) { changing = d.path; asName = `${fileName(d.path).replace(/\.[^.]+$/, '')}-new`; asGb = String(Math.ceil((d.size ?? 0) / 1024 ** 3) * 2 || ''); asKind = 'vhdx'; change = 'grow'; }
  const now = (d.size ?? 0) / 1024 ** 3;
  const to = KINDS_TO.find((k) => k[0] === asKind)!;
  const ext = change === 'convert' ? to[1] : d.kind.toLowerCase();
  const max = d.kind === 'VHD' ? 2040 : 65536;
  const gb = Number(asGb);
  const ready = !!asName.trim() && (change !== 'grow' || (Number.isInteger(gb) && gb > now && gb <= max)) && !(change === 'convert' && to[1] === 'vhd' && now > 2040) && !(change === 'compact' && d.grows === false);
  const start = () => void act<Disk>(tp('Answer the Windows prompt, then wait. A big disk takes a while.', '喺 Windows 彈出嘅框度答佢，跟住等下。大嘅磁碟要耐啲。'),
    { op: `disk-${change === 'grow' ? 'resize' : change}`, path: d.path, name: asName, gigabytes: gb, format: to[1], fixed: to[3] },
    (made) => { picked = made.path; return tp(`${fileName(made.path)} is ready. ${fileName(d.path)} is as it was.`, `${fileName(made.path)} 整好喇，${fileName(d.path)} 原封不動。`); });
  return html`<section class="m-change" aria-label=${tp('Change this disk', '改呢個磁碟')}>
    <h3>${tp('Change this disk', '改呢個磁碟')}</h3>
    ${seg(tp('What to change', '改乜嘢'), change, [['grow', tp('Grow', '加大')], ['convert', tp('Convert', '轉格式')], ['compact', tp('Compact', '壓實')]], (v) => { change = v; redraw(); })}
    ${change === 'grow' ? html`${textField(tp('New size in GB', '新容量（GB）'), asGb, (v) => { asGb = v; redraw(); }, { type: 'number' })}
      <p class="muted">${tp(`More than ${+now.toFixed(1)} GB, up to ${max}. The partitions inside keep their size.`, `要大過 ${+now.toFixed(1)} GB，最多 ${max}。入面嘅分區大細唔變。`)}</p>` : nothing}
    ${change === 'convert' ? html`${seg(tp('New kind', '新種類'), asKind, KINDS_TO.map((k): [string, string] => [k[0], k[3] ? tp(`${k[2]}, full size`, `${k[2]}，固定大小`) : tp(`${k[2]}, grows`, `${k[2]}，自動增大`)]), (v) => { asKind = v; redraw(); })}
      ${to[1] === 'vhd' && now > 2040 ? note('bad', tp('This disk is too big for a VHD, which holds at most 2040 GB.', '呢個磁碟太大，VHD 最多裝 2040 GB。')) : nothing}` : nothing}
    ${change === 'compact' ? html`<p class="muted">${d.grows === false ? tp('A full size disk has nothing to give back.', '固定大小嘅磁碟冇位可以還。') : tp('Gives unused room back to this computer. The disk keeps its size.', '將冇用到嘅位還返俾部機，磁碟容量唔變。')}</p>` : nothing}
    ${textField(tp('Save the new file as', '新檔案叫咩名'), asName, (v) => { asName = v; redraw(); }, { supporting: `.${ext}, ${tp('in the same folder', '放喺同一個資料夾')}` })}
    <p class="muted">${tp('The disk must be detached. It is not changed, so keep room for a second file. Windows asks for permission first.', '個磁碟要卸載咗先。原本嗰個唔會改，所以要有位放多一個檔案。Windows 會先問你攞權限。')}</p>
    <div class="row">${btn(change === 'grow' ? tp('Make the bigger disk', '整大啲嗰個') : change === 'convert' ? tp('Convert', '轉換') : tp('Compact', '壓實'), start, { kind: 'filled', disabled: !ready || !!busy })}</div>
  </section>`;
}

function detail(d: Disk): TemplateResult {
  const rows: [string, string][] = [
    [tp('Folder', '資料夾'), d.path.slice(0, -fileName(d.path).length - 1)],
    [tp('Kind', '種類'), kindText(d)],
    [tp('Size', '容量'), d.size === undefined ? tp('Unknown', '唔知') : size(d.size)],
    [tp('On disk', '實際佔用'), size(d.onDisk)],
    ...(d.child ? [[tp('Parent', '母碟'), tp('Needs its parent file', '要連母碟一齊用')] as [string, string]] : []),
  ];
  return panel(fileName(d.path), html`<div class="t-pad t-stack">
    <dl class="m-facts">${rows.map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>
    ${d.kind === 'unknown' ? nothing : html`
      ${load<{ attached: boolean | null }>(`machines:state:${d.path}`, () => ask({ op: 'disk-state', path: d.path }), (s) => html`<div class="row">
        ${s.attached ? btn(tp('Detach', '卸載'), () => setAttach(d, false), { kind: 'outlined', icon: 'eject', disabled: !!busy }) : btn(tp('Attach', '掛載'), () => setAttach(d, true), { kind: 'tonal', icon: 'add_link', disabled: !!busy })}
        <span class="muted">${s.attached === null ? tp('Windows did not say whether it is attached.', 'Windows 冇講佢掛載咗未。') : s.attached ? tp('Attached now', '而家掛載緊') : tp('Not attached', '未掛載')}</span></div>
        ${d.kind === 'ISO' ? nothing : html`<p class="muted">${tp('Windows asks for permission first. Only you can answer it.', 'Windows 會先問你攞權限，淨係你先答得。')}</p>`}
        ${d.kind === 'ISO' || d.child || s.attached !== false ? nothing : changes(d)}`)}`}
  </div>`);
}

function diskList(list: Disk[]): TemplateResult {
  if (!list.length) return html`<p class="t-pad muted">${tp('No VHD, VHDX or ISO files are in this folder.', '呢個資料夾冇 VHD、VHDX 或者 ISO 檔。')}</p>`;
  const { items } = filterBy(diskSearch, list, (d) => `${d.path} ${d.kind}`, redraw);
  return html`<div class="t-pad">${searchBox({ label: tp('Search names', '搵名'), state: diskSearch, onChange: redraw, id: 'disk-search' })}</div>
    <ul class="t-list">${items.map((d) => html`<li class=${picked === d.path ? 'on' : ''}><button type="button" class="m-row" aria-pressed=${String(picked === d.path)} @click=${() => { picked = d.path; redraw(); }}>
      ${icon(d.kind === 'ISO' ? 'album' : 'hard_drive')}<span class="t-grow"><strong>${fileName(d.path)}</strong><span class="muted">${kindText(d)}</span></span><span class="m-num">${d.size === undefined ? '' : size(d.size)}</span></button></li>`)}</ul>
    ${!items.length ? html`<p class="t-pad muted">${tp('No file matches that.', '冇檔案啱呢個字。')}</p>` : nothing}`;
}

function disks(): TemplateResult {
  const open = () => { shown = folder.trim(); picked = ''; said = undefined; refresh('machines:list'); };
  return html`${state()}
    <div class="t-split">
      <div class="t-col">
        ${panel(tp('Folder', '資料夾'), html`<div class="t-pad t-stack">
          ${pathField({ id: 'disk-folder', label: tp('Folder with disk files', '放磁碟檔嘅資料夾'), value: folder, kind: 'folder', onChange: (v) => { folder = v; redraw(); }, update: redraw })}
          <div class="row">${btn(tp('Look in this folder', '睇下呢個資料夾'), open, { kind: 'filled', icon: 'search', disabled: !folder.trim() })}</div></div>`)}
        ${shown ? load<Disk[]>(`machines:list:${shown}`, () => ask({ op: 'disk-list', folder: shown }), (list) => {
          const d = list.find((x) => x.path === picked);
          return html`${panel(tp('Disk files', '磁碟檔'), diskList(list))}${d ? detail(d) : nothing}`;
        }) : nothing}
      </div>
      ${panel(tp('New virtual disk', '新虛擬磁碟'), html`<div class="t-pad t-stack">
        ${textField(tp('Name', '名'), newName, (v) => { newName = v; redraw(); })}
        ${textField(tp('Size in GB', '容量（GB）'), newGb, (v) => { newGb = v; redraw(); }, { type: 'number' })}
        ${seg(tp('Type', '類型'), newType, [['grows', tp('Grows', '自動增大')], ['fixed', tp('Full size', '固定大小')]], (v) => { newType = v; redraw(); })}
        <p class="muted">${newType === 'fixed' ? tp('A full size VHD, up to 2040 GB, made in the folder on the left. It takes all its room at once, and Windows asks for permission first.', '會喺左邊嗰個資料夾整個固定大小嘅 VHD，最多 2040 GB。一次過佔晒啲位，Windows 會先問你攞權限。') : tp('A growing VHD, up to 2040 GB, made in the folder on the left. It starts small and needs no permission.', '會喺左邊嗰個資料夾整個自動增大嘅 VHD，最多 2040 GB。一開始好細，唔使攞權限。')}</p>
        <div class="row">${btn(tp('Make it', '整啦'), create, { kind: 'filled', icon: 'add', disabled: !folder.trim() || !newName.trim() || !Number(newGb) || !!busy })}</div></div>`)}
    </div>`;
}

/* Test machines */

const vmSearch = newSearch();
let snaps = '';
let snapName = '';

/** Both changes are final, so each one names the machine and the snapshot before anything runs. */
async function changeSnapshot(m: Machine, name: string, what: 'restore' | 'delete'): Promise<void> {
  if (busy) return;
  const restore = what === 'restore';
  const yes = await confirm(
    restore ? tp(`Go ${m.name} back to "${name}"?`, `將 ${m.name} 還原去「${name}」？`) : tp(`Delete "${name}" from ${m.name}?`, `由 ${m.name} 刪走「${name}」？`),
    restore
      ? tp(`Everything changed inside ${m.name} since the snapshot "${name}" is lost, and a running machine stops. Take a snapshot first to keep it. This PC and other machines do not change.`,
        `${m.name} 入面由快照「${name}」之後改過嘅嘢全部會冇，行緊嘅話會停。想留就先影多張快照。呢部電腦同其他虛擬機唔受影響。`)
      : tp(`The snapshot "${name}" of ${m.name} is removed for good. ${m.name} can no longer go back to it. The machine itself stays as it is now.`,
        `${m.name} 嘅快照「${name}」會永久移除，之後返唔到去嗰刻。部機而家嘅狀態唔變。`),
    restore ? tp('Go back', '還原') : tp('Delete snapshot', '刪除快照'));
  if (!yes) return;
  await act(restore ? tp(`Going back to ${name}`, `還原緊去 ${name}`) : tp(`Deleting ${name}`, `刪緊 ${name}`),
    { op: restore ? 'vm-restore' : 'vm-delete-snapshot', path: m.path, name },
    () => restore ? tp(`${m.name} is back at "${name}".`, `${m.name} 返咗去「${name}」。`) : tp(`"${name}" is deleted from ${m.name}.`, `${m.name} 嘅「${name}」刪咗。`));
}

function machineRow(m: Machine): TemplateResult {
  const go = (op: 'vm-start' | 'vm-stop') => void act(op === 'vm-start' ? tp(`Starting ${m.name}`, `開緊 ${m.name}`) : tp(`Shutting down ${m.name}`, `熄緊 ${m.name}`), { op, path: m.path },
    () => op === 'vm-start' ? tp(`${m.name} is started, without a window.`, `${m.name} 開咗，冇彈窗。`) : tp(`${m.name} is shut down.`, `${m.name} 熄咗。`));
  return html`<li class="m-machine">
    <div class="m-head">${icon('desktop_windows')}<span class="t-grow"><strong>${m.name}</strong><span class="muted">${m.system || tp('System not stated', '冇講係咩系統')}, ${m.cores} ${tp('cores', '核')}, ${+(m.memoryMb / 1024).toFixed(1)} GB</span></span>
      <span class="m-badge ${m.running ? 'on' : ''}">${m.running ? tp('Running', '行緊') : tp('Off', '熄咗')}</span></div>
    <div class="row">
      ${m.running ? btn(tp('Shut down', '熄機'), () => go('vm-stop'), { kind: 'outlined', icon: 'power_settings_new', disabled: !!busy }) : btn(tp('Start', '開機'), () => go('vm-start'), { kind: 'tonal', icon: 'play_arrow', disabled: !!busy })}
      ${m.running ? nothing : btn(tp('Open its screen', '開機睇畫面'), () => void act(tp(`Opening ${m.name}`, `開緊 ${m.name}`), { op: 'vm-open', path: m.path }, () => tp(`${m.name} is started in a VMware window.`, `${m.name} 喺 VMware 視窗開咗。`)), { kind: 'text', icon: 'desktop_windows', disabled: !!busy })}
      ${btn(tp('Snapshots', '快照'), () => { snaps = snaps === m.path ? '' : m.path; snapName = ''; redraw(); }, { kind: 'text', icon: 'photo_camera' })}
    </div>
    ${snaps === m.path ? html`<div class="m-snaps">
      ${load<string[]>(`machines:snaps:${m.path}`, () => ask({ op: 'vm-snapshots', path: m.path }), (names) => names.length ? html`<ul>${names.map((n) => html`<li>${icon('photo_camera')}<span class="t-grow">${n}</span>
        ${btn(tp('Go back to it', '還原去呢度'), () => void changeSnapshot(m, n, 'restore'), { kind: 'text', icon: 'history', disabled: !!busy })}
        ${iconBtn('delete', tp(`Delete ${n} from ${m.name}`, `由 ${m.name} 刪走 ${n}`), () => void changeSnapshot(m, n, 'delete'), !!busy)}</li>`)}</ul>` : html`<p class="muted">${tp('No snapshots yet.', '未影過快照。')}</p>`)}
      <div class="row">${textField(tp('New snapshot name', '新快照個名'), snapName, (v) => { snapName = v; redraw(); })}
        ${btn(tp('Take snapshot', '影快照'), () => void act(tp('Taking the snapshot', '影緊快照'), { op: 'vm-snapshot', path: m.path, name: snapName.trim() }, () => { snapName = ''; return tp('Snapshot taken.', '快照影好喇。'); }), { kind: 'tonal', disabled: !snapName.trim() || !!busy })}</div></div>` : nothing}
  </li>`;
}

function machines(): TemplateResult {
  return html`${state()}<div class="t-col">
    ${load<Machine[]>('machines:vms', () => ask({ op: 'vm-list' }), (list) => {
      const { items } = filterBy(vmSearch, list, (m) => `${m.name} ${m.system}`, redraw);
      return panel(tp('Test machines', '測試機'), !list.length ? html`<p class="t-pad">${tp('VMware Workstation has no machines on this computer yet. Make one there and it shows here.', 'VMware Workstation 喺呢部機未有虛擬機。喺嗰邊整一部，呢度就會見到。')}</p>` : html`
        <div class="t-pad">${searchBox({ label: tp('Search names and systems', '搵名同系統'), state: vmSearch, onChange: redraw, id: 'vm-search' })}</div>
        <ul class="t-list m-machines">${items.map(machineRow)}</ul>
        ${!items.length ? html`<p class="t-pad muted">${tp('No machine matches that.', '冇機啱呢個字。')}</p>` : nothing}`,
        btn(tp('Refresh', '重新整理'), () => refresh('machines:vms', true), { kind: 'text', icon: 'refresh' }));
    })}
    ${newTestMachine(act, !!busy)}</div>`;
}

export function view(params: string[]): TemplateResult {
  const at = ['disks', 'vms', 'pack', 'installer'].includes(params[0]) ? params[0] : '';
  const top = html`${head(tp('Machine tools', '機器工具'), tp('Virtual disks and test virtual machines, on this computer.', '虛擬磁碟同測試虛擬機，全部喺呢部機。'))}`;
  // What the last action said belongs to the tab it happened on.
  if (at !== lastTab) { lastTab = at; if (!busy) said = undefined; }
  if (!api()) return html`${top}${note('plain', tp('This page needs the Windows desktop app. A browser cannot reach disks or virtual machines on a computer.', '呢頁要用 Windows 桌面版。瀏覽器掂唔到電腦入面嘅磁碟同虛擬機。'))}`;
  return html`${top}
    ${tabs(tp('Machine tools', '機器工具'), at || 'overview', [['overview', '#/tools/machines', tp('Overview', '總覽')], ['disks', '#/tools/machines/disks', tp('Virtual disks', '虛擬磁碟')], ['vms', '#/tools/machines/vms', tp('Test machines', '測試機')], ['pack', '#/tools/machines/pack', tp('Quick pack', '快速打包')], ['installer', '#/tools/machines/installer', tp('Installer builder', '安裝程式製作')]])}
    ${at === 'disks' ? disks() : at === 'vms' ? machines() : at === 'pack' ? html`${state()}${quickPack(ask, act, !!busy)}` : at === 'installer' ? html`${state()}${installerBuilder(ask, act, !!busy)}` : overview()}`;
}
