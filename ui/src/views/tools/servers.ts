// Java game servers on the host: the list, making one, and one server's pages. Every action runs on
// the host; what is shown is what the host answered.
import { TemplateResult, nothing } from 'lit';
import { html } from '../../words';
import { tp } from '../../i18n';
import { cantonese } from '../../cantonese';
import { btn, icon, select, textField, toggle } from '../../c';
import { load, redraw, refresh } from '../../load';
import { confirm } from '../../ui';
import { askBridge } from '../../bridge';
import { apiBase, isDemo } from '../../api';
import { csrfToken, hostStatus } from '../../auth';
import { uploadBlocked } from '../storage/state';
import { newSearch, searchBox, filterBy } from '../../regex/search-box';
import { head, note, panel, tabs } from './parts';

interface Server { id: string; name: string; version: string; kind: Kind; build?: number; loader?: string; port: number; memoryMb: number; java: number | null; eula: boolean; state: 'stopped' | 'starting' | 'running' | 'stopping' | 'unknown'; downloaded: boolean; busy?: string; players: string[] }
interface Live extends Server { since?: string; stopAsked?: number; forceAfter: number; crashed: boolean; log: string[] }
interface Setting { type: 'boolean' | 'number' | 'choice' | 'text'; min?: number; max?: number; choices?: string[] }
interface Version { id: string; type: string; released: string }

type Kind = 'vanilla' | 'paper' | 'fabric';
const KINDS: Record<Kind, string> = { vanilla: 'Vanilla', paper: 'Paper', fabric: 'Fabric' };
const PUBLISHER: Record<Kind, string> = { vanilla: 'Mojang', paper: 'PaperMC', fabric: 'FabricMC' };
const edition = (s: Server) => `${KINDS[s.kind]} ${s.version}`;

async function ask<T>(op: `mc-${string}`, more: object = {}): Promise<T> {
  const r = await askBridge({ ...more, op });
  if (!r.ok) throw new Error(tp(r.error || 'The host did not answer.', r.errorZh || r.error || '主機冇回應。'));
  return JSON.parse(r.output || 'null') as T;
}

let busy = '';
let said: { tone: 'ok' | 'bad'; text: string } | undefined;
let page = '';

/** Runs one action, keeps the buttons still meanwhile, and says how it went. */
async function act(what: string, op: `mc-${string}`, more: object, done?: (value: unknown) => string | void): Promise<boolean> {
  if (busy) return false;
  busy = what; said = undefined; redraw();
  let ok = true;
  try {
    const text = done?.(await ask(op, more));
    if (text) said = { tone: 'ok', text };
  } catch (e) { said = { tone: 'bad', text: (e as Error).message }; ok = false; }
  busy = '';
  refresh('mc:', true);
  return ok;
}

const status = () => html`<div class="mc-said">${busy ? html`<p class="t-pad" role="status" aria-busy="true">${busy}</p>` : nothing}${said ? note(said.tone, said.text) : nothing}</div>`;

const stateName = (s: Server['state']) => ({ stopped: tp('Stopped', '停咗'), starting: tp('Starting', '開緊'), running: tp('Running', '行緊'), stopping: tp('Saving and stopping', '儲存緊，準備停'), unknown: tp('Not known', '唔清楚') })[s];
const stateIcon = (s: Server['state']) => ({ stopped: 'stop_circle', starting: 'hourglass_top', running: 'play_circle', stopping: 'hourglass_bottom', unknown: 'help' })[s];
const megabytes = (n: number) => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`;
const when = (at: string) => new Date(at).toLocaleString(cantonese() ? 'zh-HK' : undefined, { hour12: false, dateStyle: 'medium', timeStyle: 'short' });

/** Asks the host again while a server is doing something, for as long as its page is on screen. */
let timer: number | undefined;
function watch(active: boolean): void {
  if (!active || timer !== undefined) return;
  timer = window.setTimeout(() => { timer = undefined; if (document.querySelector('.mc-live')) refresh('mc:', true); }, 2000);
}

/* The list */

const search = newSearch();

function list(): TemplateResult {
  return html`${head(tp('Minecraft servers', 'Minecraft 伺服器'), tp('Java servers that run on your host, each in its own folder.', '喺你部主機行嘅 Java 版伺服器，每個有自己嘅資料夾。'))}
    ${status()}
    <div class="t-split">
      ${load<Server[]>('mc:list', () => ask('mc-list'), (all) => {
        const { items } = filterBy(search, all, (s) => `${s.name} ${edition(s)} ${stateName(s.state)}`, redraw);
        watch(all.some((s) => s.state === 'starting' || s.state === 'stopping'));
        return panel(tp('Your servers', '你嘅伺服器'), html`<div class="t-pad">${searchBox({ label: tp('Find a server', '搵伺服器'), state: search, onChange: redraw, id: 'mc-search' })}</div>
          ${items.length ? html`<ul class="t-list">${items.map((s) => html`<li><a href="#/tools/servers/${s.id}">${icon(stateIcon(s.state))}<span class="t-grow"><strong>${s.name}</strong><span class="muted">${edition(s)}, ${stateName(s.state)}, ${tp('port', '埠')} ${s.port}</span></span>${icon('chevron_right')}</a></li>`)}</ul>`
            : html`<p class="t-pad muted">${all.length ? tp('No server matches that.', '冇伺服器啱呢個字。') : tp('No server yet. Make the first one.', '仲未有伺服器，整第一個啦。')}</p>`}`,
          html`<a class="t-back" href="#/tools/servers/new">${icon('add')}${tp('New server', '新伺服器')}</a>`);
      })}
      ${load<{ java: number | null; folder: string }>('mc:status', () => ask('mc-status'), (h) => panel(tp('The host', '主機'), html`<div class="t-pad t-stack">
        ${h.java ? note('ok', tp(`Java ${h.java} is installed.`, `裝咗 Java ${h.java}。`)) : note('warn', tp('Java was not found. A server cannot start until Java is installed on the host.', '搵唔到 Java。主機裝咗 Java 先開到伺服器。'))}
        <p class="muted">${tp('Files are kept in', '檔案放喺')} <span class="mc-path">${h.folder}</span></p>
        <p class="muted">${tp('Java edition only, on this host: Vanilla, Paper or Fabric. Docker, SSH, a world generator and whitelist approval by code are not built yet.', '淨係得 Java 版，喺呢部主機行：Vanilla、Paper 或者 Fabric。Docker、SSH、世界產生器同用碼批白名單仲未做。')}</p></div>`))}
    </div>`;
}

/* A new server */

const draft = { kind: 'vanilla' as Kind, name: '', version: '', port: '25565', memory: '2048', snapshots: false };

function create(): TemplateResult {
  return html`${head(tp('New server', '新伺服器'), tp('Nothing is downloaded until you press the download button.', '你唔撳下載，乜都唔會落。'))}
    ${status()}
    ${panel(tp('Kind', '種類'), html`<div class="t-pad mc-form">${select(tp('Server type', '伺服器種類'), draft.kind, [['vanilla', tp('Vanilla, from Mojang', 'Vanilla（Mojang 原版）')], ['paper', tp('Paper, runs plugins', 'Paper（行插件）')], ['fabric', tp('Fabric, runs mods', 'Fabric（行模組）')]], (v) => { draft.kind = v as Kind; draft.version = ''; redraw(); })}</div>`)}
    ${load<Version[]>(`mc:versions:${draft.kind}`, () => ask('mc-versions', { kind: draft.kind }), (all) => {
      const shown = all.filter((v) => draft.snapshots || v.type === 'release');
      if (!shown.some((v) => v.id === draft.version)) draft.version = shown[0]?.id ?? '';
      return panel(tp('Choose', '揀'), html`<div class="t-pad t-stack mc-form">
        ${textField(tp('Name', '名'), draft.name, (v) => { draft.name = v; redraw(); })}
        ${select(tp('Version', '版本'), draft.version, shown.map((v) => [v.id, v.id]), (v) => { draft.version = v; redraw(); })}
        ${toggle(tp('Show test versions', '顯示測試版'), draft.snapshots, (v) => { draft.snapshots = v; redraw(); })}
        <div class="t-options">${textField(tp('Port', '埠號'), draft.port, (v) => { draft.port = v; redraw(); }, { type: 'number' })}${textField(tp('Memory (MB)', '記憶體 (MB)'), draft.memory, (v) => { draft.memory = v; redraw(); }, { type: 'number' })}</div>
        <div class="row">${btn(tp('Make the server', '整伺服器'), () => void act(tp('Making it', '整緊'), 'mc-create', { name: draft.name, kind: draft.kind, version: draft.version, port: Number(draft.port), memoryMb: Number(draft.memory) }, (s) => { draft.name = ''; location.hash = `#/tools/servers/${(s as Server).id}`; }), { icon: 'add', disabled: !!busy || !draft.name.trim() || !draft.version })}<a class="t-back" href="#/tools/servers">${tp('Cancel', '取消')}</a></div></div>`);
    })}`;
}

/* One server */

let agreed = false;
let command = '';

function overview(s: Live): TemplateResult {
  const still = s.state === 'stopped';
  const mayForce = s.state === 'stopping' && !!s.stopAsked && Date.now() - s.stopAsked >= s.forceAfter;
  const step = (done: boolean, title: string, body: unknown) => html`<li class="mc-step">${icon(done ? 'check_circle' : 'radio_button_unchecked')}<div class="t-grow"><strong>${title}</strong>${body}</div></li>`;
  return html`<div class="t-split">
    ${panel(tp('Run', '開機'), html`<div class="t-pad t-stack">
      <p role="status"><strong>${stateName(s.state)}</strong>${s.since ? html` <span class="muted">${tp('since', '由')} ${when(s.since)}</span>` : nothing}</p>
      ${s.crashed ? note('bad', tp('The server stopped by itself. The console shows its last lines.', '伺服器自己停咗，睇下主控台最尾嗰幾行。')) : nothing}
      ${s.state === 'unknown' ? note('warn', tp('The host restarted while this server may have been running. Stop that process on the host before starting it again.', '主機重開過，呢個伺服器可能仲行緊。喺主機停咗嗰個程序先好再開。')) : nothing}
      <div class="row">
        ${btn(tp('Start', '開'), () => void act(tp('Starting', '開緊'), 'mc-start', { id: s.id }), { icon: 'play_arrow', disabled: !!busy || !still || !s.downloaded || !s.eula })}
        ${btn(tp('Stop', '停'), () => void act(tp('Asking it to stop', '叫緊佢停'), 'mc-stop', { id: s.id }), { kind: 'tonal', icon: 'stop', disabled: !!busy || !(s.state === 'running' || s.state === 'starting') })}
        ${btn(tp('Restart', '重新開'), () => void act(tp('Restarting', '重開緊'), 'mc-restart', { id: s.id }), { kind: 'outlined', icon: 'restart_alt', disabled: !!busy || s.state !== 'running' })}
        ${mayForce ? btn(tp('Stop at once', '即刻熄'), async () => { if (await confirm(tp('Stop at once?', '即刻熄？'), tp('Anything not saved yet is lost, and the world can be damaged.', '未儲存嘅嘢會冇晒，個世界亦可能壞。'), tp('Stop at once', '即刻熄'))) await act(tp('Stopping', '熄緊'), 'mc-stop', { id: s.id, force: true }); }, { kind: 'text', icon: 'dangerous' }) : nothing}
      </div>
      <p class="muted">${s.players.length ? `${tp('Playing now', '而家喺度玩')}: ${s.players.join(', ')}` : tp('Nobody is playing.', '而家冇人玩。')}</p></div>`)}
    ${panel(tp('Before the first start', '第一次開之前'), html`<ul class="mc-steps">
      ${step(s.downloaded, tp('Server file', '伺服器檔'), s.downloaded ? html`<p class="muted">${tp(`Downloaded from ${PUBLISHER[s.kind]} and checked.${s.build ? ` Paper build ${s.build}.` : ''}${s.loader ? ` Fabric Loader ${s.loader}.` : ''}`, `已經由 ${PUBLISHER[s.kind]} 下載，校驗啱數。${s.build ? `Paper 第 ${s.build} 版。` : ''}${s.loader ? `Fabric Loader ${s.loader}。` : ''}`)}</p>`
        : html`<p class="muted">${tp(`Fetches ${edition(s)} from ${PUBLISHER[s.kind]} and checks it.`, `向 ${PUBLISHER[s.kind]} 攞 ${edition(s)}，再校驗。`)}${s.kind === 'paper' ? tp(' At its first start Paper also fetches the server file from Mojang.', ' 第一次開嘅時候，Paper 仲會自己向 Mojang 攞伺服器檔。') : nothing}</p>${btn(tp('Download', '下載'), () => void act(tp('Downloading. This can take a minute.', '下載緊，可能要一分鐘。'), 'mc-download', { id: s.id }, () => tp('Downloaded and checked.', '下載好，校驗啱數。')), { icon: 'download', disabled: !!busy || !still })}`)}
      ${step(s.eula, tp('Minecraft licence', 'Minecraft 授權條款'), s.eula ? html`<p class="muted">${tp('You accepted it.', '你同意咗。')}</p>`
        : html`<p><a href="https://aka.ms/MinecraftEULA" target="_blank" rel="noreferrer">${tp('Read the licence', '睇授權條款')}</a></p>${toggle(tp('I have read it and I accept it', '我睇咗，亦都同意'), agreed, (v) => { agreed = v; redraw(); })}${btn(tp('Accept', '同意'), () => void act(tp('Saving', '儲存緊'), 'mc-accept', { id: s.id, accept: agreed }, () => { agreed = false; }), { kind: 'tonal', disabled: !!busy || !agreed || !still })}`)}
      ${s.java ? step(false, tp(`Java ${s.java} or newer`, `Java ${s.java} 或以上`), html`<p class="muted">${tp('The Docker image and the appliances include Java. Anywhere else, install it on the host. It is checked at each start.', 'Docker 映像同裝置版已經有 Java。其他主機就要自己裝。每次開伺服器都會查。')}</p>`) : nothing}
    </ul>`)}
  </div>`;
}

function consolePage(s: Live): TemplateResult {
  const send = () => void act(tp('Sending', '送緊'), 'mc-command', { id: s.id, command }, () => { command = ''; });
  return panel(tp('Console', '主控台'), html`<div class="t-pad t-stack">
    ${s.log.length ? html`<pre class="t-pre tall mc-log" tabindex="0" aria-label=${tp('Server log', '伺服器記錄')}>${s.log.join('\n')}</pre>` : html`<p class="muted">${tp('Nothing yet. Lines appear when the server runs.', '仲未有嘢，伺服器行起上嚟就有。')}</p>`}
    <form class="mc-command" @submit=${(e: Event) => { e.preventDefault(); if (command.trim()) send(); }}>
      ${textField(tp('One command', '一句指令'), command, (v) => { command = v; redraw(); }, { placeholder: 'say hello' })}
      ${btn(tp('Send', '送出'), () => send(), { important: true, icon: 'send', disabled: !!busy || !command.trim() || !(s.state === 'running' || s.state === 'starting') })}
    </form>
    ${s.state === 'stopped' ? html`<p class="muted">${tp('Start the server to send commands.', '開咗伺服器先送到指令。')}</p>` : nothing}</div>`);
}

const NAMES: Record<string, [string, string]> = {
  motd: ['Message in the server list', '伺服器清單顯示嘅字'], 'level-name': ['World folder name', '世界資料夾名'], 'level-seed': ['World generation number', '世界生成碼'],
  gamemode: ['Game mode', '遊戲模式'], difficulty: ['Difficulty', '難度'], hardcore: ['Hardcore', '極限模式'], pvp: ['Players can hurt each other', '玩家可以互打'],
  'force-gamemode': ['Always use the game mode above', '一定用上面個模式'], 'allow-flight': ['Allow flying', '准許飛'], 'allow-nether': ['Allow the Nether', '開放地獄'],
  'max-players': ['Most players at once', '最多幾多人'], 'view-distance': ['View distance', '視野距離'], 'simulation-distance': ['Simulation distance', '模擬距離'],
  'spawn-protection': ['Protected area at spawn', '出生點保護範圍'], 'player-idle-timeout': ['Remove idle players after (minutes)', '掛機幾多分鐘就踢'],
  'white-list': ['Only listed players may join', '淨係名單上嘅人入到'], 'enforce-whitelist': ['Remove players who are taken off the list', '喺名單剔除就即刻請走'],
  'online-mode': ['Check accounts with Mojang', '同 Mojang 核對帳戶'], 'enable-command-block': ['Command blocks', '指令方塊'],
  'server-port': ['Port', '埠號'], 'server-ip': ['Listen on this address only', '淨係聽呢個地址'], 'enable-status': ['Show in the server list', '喺清單顯示上線'], 'hide-online-players': ['Hide who is playing', '唔公開邊個喺度玩'],
};

let edits: Record<string, string> = {};
const settingSearch = newSearch();

function settingsPage(s: Live): TemplateResult {
  return load<{ values: Record<string, string>; known: Record<string, Setting> }>(`mc:settings:${s.id}`, () => ask('mc-settings', { id: s.id }), ({ values, known }) => {
    const keys = [...new Set([...Object.keys(known), ...Object.keys(values)])];
    const { items } = filterBy(settingSearch, keys, (k) => `${k} ${(NAMES[k] ?? []).join(' ')}`, redraw);
    const still = s.state === 'stopped';
    const control = (key: string) => {
      const k = known[key];
      const label = NAMES[key] ? tp(...NAMES[key]) : key;
      const value = edits[key] ?? values[key] ?? '';
      const put = (v: string) => { edits[key] = v; redraw(); };
      if (k?.type === 'boolean' && value) return toggle(label, value === 'true', (v) => put(String(v)), key);
      const unset: [string, string] = ['', tp('Server default', '跟伺服器預設')];
      if (k?.type === 'boolean') return select(label, value, [unset, ['true', tp('On', '開')], ['false', tp('Off', '熄')]], put);
      if (k?.type === 'choice') return select(label, value, [unset, ...k.choices!.map((c): [string, string] => [c, c])], put);
      return textField(label, value, put, k?.type === 'number' ? { type: 'number', supporting: `${k.min} - ${k.max}` } : {});
    };
    const changed = Object.entries(edits).filter(([k, v]) => v !== '' && v !== values[k]);
    return panel(tp('Settings', '設定'), html`<div class="t-pad t-stack">
      ${still ? nothing : note('plain', tp('Stop the server to change settings: a running server writes this file itself.', '停咗伺服器先改得設定，行緊嗰陣佢會自己寫呢個檔。'))}
      ${searchBox({ label: tp('Find a setting', '搵設定'), state: settingSearch, onChange: redraw, id: 'mc-settings-search' })}
      <div class="mc-settings">${items.map((k) => html`<div>${control(k)}</div>`)}</div>
      ${items.length ? nothing : html`<p class="muted">${tp('No setting matches that.', '冇設定啱呢個字。')}</p>`}</div>`,
      html`${btn(tp('Save', '儲存'), () => void act(tp('Saving', '儲存緊'), 'mc-settings-set', { id: s.id, values: Object.fromEntries(changed) }, () => { edits = {}; return tp('Saved.', '儲存咗。'); }), { icon: 'save', disabled: !!busy || !still || !changed.length })}${btn(tp('Undo changes', '取消改動'), () => { edits = {}; redraw(); }, { kind: 'text', disabled: !Object.keys(edits).length })}`);
  });
}

let playerName = '';

function playersPage(s: Live): TemplateResult {
  const on = s.state === 'running';
  const run = (action: string, name: string) => void act(tp('Telling the server', '話緊畀伺服器知'), 'mc-player', { id: s.id, action, name }, () => tp('Sent. The console shows what the server answered.', '送咗，睇主控台個伺服器點答。'));
  const names = (title: string, list: string[], undo?: [string, string]) => panel(title, list.length
    ? html`<ul class="t-list">${list.map((n) => html`<li><div><span class="t-grow"><strong>${n}</strong></span>${undo ? btn(undo[1], () => run(undo[0], n), { kind: 'text', disabled: !!busy || !on }) : nothing}</div></li>`)}</ul>`
    : html`<p class="t-pad muted">${tp('Nobody.', '冇人。')}</p>`);
  return html`${panel(tp('A player', '玩家'), html`<div class="t-pad t-stack">
      ${on ? nothing : note('plain', tp('Start the server to change these lists: it looks each name up itself.', '開咗伺服器先改得名單，啲名係佢自己查嘅。'))}
      ${textField(tp('Player name', '玩家名'), playerName, (v) => { playerName = v; redraw(); })}
      <div class="row">${([['allow', tp('Add to whitelist', '加入白名單'), 'person_add'], ['op', tp('Make operator', '畀管理權'), 'shield_person'], ['kick', tp('Remove from game', '踢出遊戲'), 'logout'], ['ban', tp('Ban', '封鎖'), 'block']] as const).map(([action, label, i]) => btn(label, () => run(action, playerName.trim()), { kind: 'tonal', icon: i, disabled: !!busy || !on || !/^[A-Za-z0-9_]{3,16}$/.test(playerName.trim()) }))}</div></div>`)}
    ${load<{ online: string[]; allowed: string[]; ops: string[]; banned: string[] }>(`mc:players:${s.id}`, () => ask('mc-players', { id: s.id }), (p) => html`<div class="t-two">
      ${names(tp('Playing now', '而家喺度玩'), p.online, ['kick', tp('Remove', '踢出')])}
      ${names(tp('Whitelist', '白名單'), p.allowed, ['disallow', tp('Take off', '剔除')])}
      ${names(tp('Operators', '管理員'), p.ops, ['deop', tp('Take back', '收返')])}
      ${names(tp('Banned', '封鎖名單'), p.banned, ['pardon', tp('Unban', '解封')])}
    </div>`)}`;
}

function backupsPage(s: Live): TemplateResult {
  return load<{ name: string; at: string; files: number; bytes: number }[]>(`mc:backups:${s.id}`, () => ask('mc-backups', { id: s.id }), (all) => panel(tp('Backups', '備份'), html`
    <p class="t-pad muted">${tp('Kept on the same host, next to the server. Every copy is compared file by file before it counts. Restoring first backs up what is there now.', '同伺服器放喺同一部主機。每份副本逐個檔對過先算數。還原之前會先備份而家嘅嘢。')}</p>
    ${all.length ? html`<ul class="t-list mc-rows">${all.map((b) => html`<li><div>${icon('inventory_2')}<span class="t-grow"><strong>${when(b.at)}</strong><span class="muted">${b.files} ${tp('files', '個檔')}, ${megabytes(b.bytes)}</span></span>
      ${btn(tp('Restore', '還原'), async () => { if (await confirm(tp('Restore this backup?', '還原呢份備份？'), tp('The server files go back to how they were then. What is there now is backed up first.', '伺服器檔案會返去當時咁。而家嘅嘢會先備份。'), tp('Restore', '還原'))) await act(tp('Restoring', '還原緊'), 'mc-restore', { id: s.id, backup: b.name }, () => tp('Restored.', '還原咗。')); }, { kind: 'text', disabled: !!busy || s.state !== 'stopped' })}</div></li>`)}</ul>`
      : html`<p class="t-pad muted">${tp('No backup yet.', '仲未有備份。')}</p>`}`,
    btn(tp('Back up now', '即刻備份'), () => void act(tp('Copying and comparing', '抄緊同對緊'), 'mc-backup', { id: s.id }, () => tp('Backup made and checked.', '備份整好，對過冇錯。')), { icon: 'backup', disabled: !!busy || !(s.state === 'stopped' || s.state === 'running') })));
}

/* Worlds */

interface World { name: string; active: boolean; bytes: number; played: string }
let worldName = '';
let renamed: { id: string; from: string; to: string } | undefined;

/** Sends the ZIP in pieces, then has the host unpack it as a new world. */
async function bringIn(s: Live, file: File): Promise<void> {
  const blocked = uploadBlocked();
  if (busy) return;
  if (blocked) { said = { tone: 'bad', text: blocked }; redraw(); return; }
  const desktop = (globalThis as any).materialRadicle?.bridge as undefined | { run(op: unknown): Promise<{ ok: boolean; output: string; error?: string }> };
  const PIECE = 4 * 1024 * 1024;
  said = undefined;
  try {
    for (let at = 0; at < file.size; at += PIECE) {
      busy = tp(`Sending ${megabytes(at)} of ${megabytes(file.size)}`, `傳緊 ${megabytes(at)} / ${megabytes(file.size)}`); redraw();
      const piece = file.slice(at, at + PIECE);
      if (desktop) {
        const r = await desktop.run({ op: 'mc-world-piece', id: s.id, offset: at, data: new Uint8Array(await piece.arrayBuffer()) });
        if (!r.ok) throw new Error(r.error);
      } else {
        if (!csrfToken()) await hostStatus().catch(() => null);
        const res = await fetch(`${apiBase()}/bridge/minecraft-world/${s.id}?offset=${at}`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream', 'x-csrf-token': csrfToken() }, body: piece });
        const v = await res.json().catch(() => ({})) as { error?: string; errorZh?: string };
        if (!res.ok) throw new Error(tp(v.error || 'The host did not take the file.', v.errorZh || v.error || '主機冇收到個檔。'));
      }
    }
  } catch (e) { busy = ''; said = { tone: 'bad', text: (e as Error).message }; redraw(); return; }
  busy = '';
  await act(tp('Backing up and unpacking', '備份同解壓緊'), 'mc-world-add', { id: s.id, name: worldName.trim() }, () => { worldName = ''; return tp('World added. Press Use to play it.', '世界加咗。撳「用」就玩得。'); });
}

async function copyOut(s: Live, name: string): Promise<void> {
  await act(tp('Packing the world', '打緊包'), 'mc-world-export', { id: s.id, name }, (value) => {
    const file = value as { url: string; name: string; path: string };
    if ((globalThis as any).materialRadicle?.bridge) return tp(`Saved on the host as ${file.path}`, `存咗喺主機：${file.path}`);
    const a = document.createElement('a');
    a.href = `${apiBase()}${file.url}`; a.download = file.name; a.click();
    return tp('The download has started.', '開始下載。');
  });
}

function worldsPage(s: Live): TemplateResult {
  const still = s.state === 'stopped';
  if (renamed && renamed.id !== s.id) renamed = undefined;
  return html`${load<World[]>(`mc:worlds:${s.id}`, () => ask('mc-worlds', { id: s.id }), (all) => panel(tp('Worlds', '世界'), html`
    <p class="t-pad muted">${still ? tp('A backup of the whole server is made and checked before a world is added, renamed or switched.', '加、改名或者轉世界之前，會先將成個伺服器備份同對過。') : tp('Stop the server to change or copy out worlds.', '停咗伺服器先改得或者抄得走世界。')}</p>
    ${all.length ? html`<ul class="t-list mc-rows">${all.map((w) => html`<li><div>${icon(w.active ? 'public' : 'inventory_2')}<span class="t-grow"><strong>${w.name}</strong><span class="muted">${w.active ? `${tp('In use', '用緊')}, ` : ''}${megabytes(w.bytes)}, ${tp('saved', '儲存於')} ${when(w.played)}</span></span>
      ${w.active ? nothing : btn(tp('Use', '用'), () => void act(tp('Backing up and switching', '備份同轉緊'), 'mc-world-use', { id: s.id, name: w.name }, () => tp('This world is used at the next start.', '下次開就用呢個世界。')), { kind: 'tonal', disabled: !!busy || !still })}
      ${btn(tp('Copy out', '抄走'), () => void copyOut(s, w.name), { kind: 'text', disabled: !!busy || !still })}
      ${btn(tp('Rename', '改名'), () => { renamed = { id: s.id, from: w.name, to: w.name }; redraw(); }, { kind: 'text', disabled: !!busy || !still })}</div></li>`)}</ul>`
      : html`<p class="t-pad muted">${tp('No world yet. The server makes one at its first start, or bring one in below.', '仲未有世界。第一次開伺服器會自己整一個，或者喺下面帶一個入嚟。')}</p>`}
    ${renamed ? html`<div class="t-pad t-stack">${textField(tp(`New name for ${renamed.from}`, `${renamed.from} 嘅新名`), renamed.to, (v) => { renamed!.to = v; redraw(); })}<div class="row">
      ${btn(tp('Rename', '改名'), () => { const r = renamed!; void act(tp('Backing up and renaming', '備份同改名緊'), 'mc-world-rename', { id: s.id, from: r.from, to: r.to.trim() }, () => { renamed = undefined; return tp('Renamed.', '改好名。'); }); }, { disabled: !!busy || !still || !renamed.to.trim() || renamed.to.trim() === renamed.from })}
      ${btn(tp('Cancel', '取消'), () => { renamed = undefined; redraw(); }, { kind: 'text' })}</div></div>` : nothing}`))}
    ${panel(tp('Bring in a world', '帶個世界入嚟'), html`<div class="t-pad t-stack">
      <p class="muted">${tp('A ZIP of a Java world folder, the one with level.dat in it. It gets the name you give it and replaces nothing.', 'Java 版世界資料夾嘅 ZIP（入面有 level.dat）。會用你改嘅名，唔會取代任何嘢。')}</p>
      ${textField(tp('Name for the new world', '新世界嘅名'), worldName, (v) => { worldName = v; redraw(); })}
      <label class="file-btn ${busy || !still || !worldName.trim() ? 'disabled' : ''}">${icon('upload_file')}${tp('Choose a ZIP', '揀 ZIP')}<input type="file" accept=".zip,application/zip" ?disabled=${!!busy || !still || !worldName.trim()} @change=${(e: Event) => { const input = e.target as HTMLInputElement; const file = input.files?.[0]; input.value = ''; if (file) void bringIn(s, file); }}></label></div>`)}`;
}

/* Add-ons */

interface Addon { file: string; on: boolean; title: string; version?: string; bytes: number }
interface Hit { project: string; title: string; about: string; downloads: number }
let addonQuery = '';
let asked: { id: string; query: string } | undefined;

function addonsPage(s: Live): TemplateResult {
  if (s.kind === 'vanilla') return html`${note('plain', tp('A Vanilla server takes no add-ons. Make a Paper server for plugins, or a Fabric server for mods.', 'Vanilla 伺服器唔收附加元件。要插件就整 Paper 伺服器，要模組就整 Fabric。'))}`;
  const still = s.state === 'stopped';
  const look = () => { asked = { id: s.id, query: addonQuery.trim() }; refresh(`mc:find:${s.id}`, true); redraw(); };
  return html`${load<Addon[]>(`mc:addons:${s.id}`, () => ask('mc-addons', { id: s.id }), (all) => panel(tp('On this server', '呢個伺服器有'), html`
    <p class="t-pad muted">${still ? tp('A backup of the whole server is made and checked before anything changes.', '改任何嘢之前，會先將成個伺服器備份同對過。') : tp('Stop the server to change add-ons.', '停咗伺服器先改得附加元件。')}</p>
    ${all.length ? html`<ul class="t-list mc-rows">${all.map((a) => html`<li><div>${icon(a.on ? 'extension' : 'extension_off')}<span class="t-grow"><strong>${a.title}</strong><span class="muted">${a.on ? '' : `${tp('Turned off', '熄咗')}, `}${a.version ?? (a.on ? tp('Added by hand', '自己放入去') : tp('added by hand', '自己放入去'))}, ${megabytes(a.bytes)}</span></span>
      ${btn(a.on ? tp('Turn off', '熄') : tp('Turn on', '開'), () => void act(tp('Backing up and changing', '備份同改緊'), 'mc-addon-turn', { id: s.id, file: a.file, on: !a.on }), { kind: 'tonal', disabled: !!busy || !still })}
      ${btn(tp('Remove', '移除'), async () => { if (await confirm(tp(`Remove ${a.title}?`, `移除 ${a.title}？`), tp('A backup is made first. Its settings folder is left where it is.', '會先備份。佢嘅設定資料夾會留低。'), tp('Remove', '移除'))) await act(tp('Backing up and removing', '備份同移除緊'), 'mc-addon-remove', { id: s.id, file: a.file }, () => tp('Removed.', '移除咗。')); }, { kind: 'text', disabled: !!busy || !still })}</div></li>`)}</ul>`
      : html`<p class="t-pad muted">${tp('Nothing installed yet.', '仲未裝任何嘢。')}</p>`}`))}
    ${panel(tp('Find on Modrinth', '喺 Modrinth 搵'), html`<form class="t-pad mc-command" @submit=${(e: Event) => { e.preventDefault(); look(); }}>
      ${textField(s.kind === 'paper' ? tp('Plugin name', '插件名') : tp('Mod name', '模組名'), addonQuery, (v) => { addonQuery = v; redraw(); })}
      ${btn(tp('Search', '搵'), look, { icon: 'search', disabled: !!busy })}</form>
      <p class="t-pad muted">${tp(`Only ones made for ${edition(s)} are shown. Add-ons are other people's programs and run on your host. The game runs without your Radicle key, sign-in or app settings, but an add-on can still read files the host's user can read, so install only ones you trust.`, `淨係顯示啱 ${edition(s)} 嘅。附加元件係其他人寫嘅程式，會喺你部主機行。遊戲行嘅時候唔會攞到你嘅 Radicle 鎖匙、登入或者程式設定，但係附加元件仍然讀得到主機用戶讀得到嘅檔，所以淨係裝你信得過嘅。`)}</p>
      ${asked?.id === s.id ? load<Hit[]>(`mc:find:${s.id}`, () => ask('mc-addon-search', { id: s.id, query: asked!.query }), (hits) => hits.length
        ? html`<ul class="t-list mc-rows">${hits.map((h) => html`<li><div>${icon('deployed_code')}<span class="t-grow"><strong>${h.title}</strong><span class="muted">${h.about}</span></span>
          ${btn(tp('Install', '安裝'), () => void act(tp('Downloading, checking and backing up', '下載、校驗同備份緊'), 'mc-addon-install', { id: s.id, project: h.project }, (v) => { const names = (v as { changed: string[] }).changed.join(', '); return tp(`Installed: ${names}`, `裝咗：${names}`); }), { kind: 'tonal', icon: 'download', disabled: !!busy || !still })}</div></li>`)}</ul>`
        : html`<p class="t-pad muted">${tp('Nothing fits that name.', '冇嘢啱呢個名。')}</p>`) : nothing}`)}`;
}

/* Schedule */

interface Ran { at: string; ok: boolean; skipped?: boolean; error?: string; errorZh?: string }
interface Plan { restartAt: string; backupAt: string; keep: number; zone: string; last: { restart?: Ran; backup?: Ran } }
let plan: { id: string; restartAt: string; backupAt: string; keep: string } | undefined;

function schedulePage(s: Live): TemplateResult {
  return load<Plan>(`mc:schedule:${s.id}`, () => ask('mc-schedule', { id: s.id }), (now) => {
    if (plan?.id !== s.id) plan = { id: s.id, restartAt: now.restartAt, backupAt: now.backupAt, keep: String(now.keep) };
    const p = plan;
    const changed = p.restartAt !== now.restartAt || p.backupAt !== now.backupAt || p.keep !== String(now.keep);
    const ran = (title: string, r?: Ran) => html`<p class="muted">${title}: ${!r ? tp('not yet', '仲未') : `${when(r.at)}, ${r.skipped ? tp('left alone, the server was off', '伺服器熄咗，冇郁') : r.ok ? tp('done', '做好') : tp(r.error ?? '', r.errorZh ?? r.error ?? '')}`}</p>`;
    return panel(tp('Every day', '每日'), html`<div class="t-pad t-stack mc-form">
      <p class="muted">${tp(`Times are by the host's clock (${now.zone}). Empty means off. It runs while the host or the desktop app is running.`, `時間跟主機個鐘（${now.zone}）。留空即係熄。主機或者桌面版開住先會做。`)}</p>
      ${textField(tp('Restart at', '重開時間'), p.restartAt, (v) => { p.restartAt = v; redraw(); }, { placeholder: '04:00' })}
      ${textField(tp('Back up at', '備份時間'), p.backupAt, (v) => { p.backupAt = v; redraw(); }, { placeholder: '03:30' })}
      ${textField(tp('Scheduled backups to keep', '排程備份留幾多份'), p.keep, (v) => { p.keep = v; redraw(); }, { type: 'number', supporting: tp('1 - 60. Backups you make yourself are never removed.', '1 至 60。自己做嘅備份唔會刪。') })}
      <div class="row">${btn(tp('Save', '儲存'), () => void act(tp('Saving', '儲存緊'), 'mc-schedule-set', { id: s.id, restartAt: p.restartAt.trim(), backupAt: p.backupAt.trim(), keep: Number(p.keep) }, () => { plan = undefined; return tp('Saved.', '儲存咗。'); }), { icon: 'save', disabled: !!busy || !changed })}</div>
      ${ran(tp('Last restart', '上次重開'), now.last.restart)}${ran(tp('Last backup', '上次備份'), now.last.backup)}</div>`);
  });
}

const PAGES: [string, string, string, (s: Live) => TemplateResult][] = [
  ['', 'Overview', '概覽', overview], ['console', 'Console', '主控台', consolePage], ['settings', 'Settings', '設定', settingsPage], ['players', 'Players', '玩家', playersPage], ['worlds', 'Worlds', '世界', worldsPage], ['addons', 'Add-ons', '附加元件', addonsPage], ['backups', 'Backups', '備份', backupsPage], ['schedule', 'Schedule', '排程', schedulePage],
];

function one(id: string, sub: string): TemplateResult {
  const [current, , , body] = PAGES.find(([p]) => p === sub) ?? PAGES[0];
  return load<Live>(`mc:view:${id}`, () => ask('mc-view', { id }), (s) => {
    watch(s.state !== 'stopped' && s.state !== 'unknown');
    return html`<div class="mc-live">
      ${head(s.name, `${tp('Java edition', 'Java 版')} ${edition(s)}, ${stateName(s.state)}, ${tp('port', '埠')} ${s.port}`)}
      <p><a class="t-back" href="#/tools/servers">${icon('dns')}${tp('All servers', '所有伺服器')}</a></p>
      ${tabs(tp('Server pages', '伺服器分頁'), current, PAGES.map(([p, en, yue]) => [p, `#/tools/servers/${id}${p ? `/${p}` : ''}`, tp(en, yue)]))}
      ${status()}${body(s)}</div>`;
  });
}

export function view(params: string[], draw: () => void): TemplateResult {
  const [id = '', sub = ''] = params;
  const now = `${id}/${sub}`;
  // What was typed or said belongs to the page it was on.
  if (now !== page) {
    if (id !== page.split('/')[0]) { edits = {}; agreed = false; command = ''; playerName = ''; worldName = ''; renamed = undefined; addonQuery = ''; asked = undefined; plan = undefined; }
    page = now; said = undefined;
    queueMicrotask(() => { refresh('mc:'); draw(); });
  }
  if (isDemo()) return html`${head(tp('Minecraft servers', 'Minecraft 伺服器'), tp('Java servers that run on your host.', '喺你部主機行嘅 Java 版伺服器。'))}${note('plain', tp('The sample has no host to run a server on. Use the desktop app or your own host.', '樣本版冇主機行伺服器。用桌面版或者自己嘅主機。'))}`;
  return id === 'new' ? create() : id ? one(id, sub) : list();
}
