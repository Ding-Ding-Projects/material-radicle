// The Radicle CI page: the broker on this host, every run with its log, run again, run by hand,
// and the broker settings (adapters, triggers with their filters, limits) with the on/off switch.
import { nothing, TemplateResult } from 'lit';
import { btn, chip, icon, iconBtn, select, textField, toggle, progress } from '../c';
import { canAct, WHY_NO_BRIDGE } from '../bridge';
import { api, RepoSummary, isDemo } from '../api';
import { tp } from '../i18n';
import { toast } from '../ui';
import { card, empty, pageHeader } from './parts';
import { newSearch, searchBox, matcher } from './search';
import { html, say } from '../words';
import { ci, refreshCi, runDetails, ciAction, verdict, jobsFor, commitVerdict, CiRun, CiSettings, Filter, FilterKind, FILTER_VALUE, Verdict } from '../ci';
import { redraw } from '../load';

type View = 'runs' | 'settings';
let view: View = 'runs';
let picked: string | null = null;
let detail: { id: string; run?: CiRun; log?: string; note?: string; error?: string } | null = null;
let draft: CiSettings | null = null;
let brokerLog: string | null = null;
let busy = false;
let byHand: { rid: string; branch: string; commit: string } | null = null;
let repos: RepoSummary[] = [];
let timer: ReturnType<typeof setInterval> | null = null;
const search = newSearch();

const BADGE: Record<Verdict, [string, string, string]> = {
  passed: ['check', 'Passed', '通過'], failed: ['close', 'Failed', '失敗'], running: ['progress_activity', 'Running', '運行中'], waiting: ['schedule', 'Waiting', '排緊隊'],
};
export function verdictBadge(v: Verdict): TemplateResult {
  const [i, en, yue] = BADGE[v];
  return html`<span class="ci-badge" data-v=${v}>${icon(i)}<span>${tp(en, yue)}</span></span>`;
}

const FILTER_NAMES: Record<FilterKind, [string, string]> = {
  Allow: ['Always', '永遠'], Deny: ['Never', '永不'], AnyDelegate: ['A delegate pushed it', '由代表推送'], DefaultBranch: ['The default branch', '預設分支'],
  BranchCreated: ['A branch is created', '開咗新分支'], BranchUpdated: ['A branch is updated', '分支更新咗'], BranchDeleted: ['A branch is deleted', '刪咗分支'],
  TagCreated: ['A tag is created', '開咗新標籤'], TagUpdated: ['A tag is updated', '標籤更新咗'], TagDeleted: ['A tag is deleted', '刪咗標籤'],
  PatchCreated: ['A patch is opened', '開咗修補'], PatchUpdated: ['A patch is updated', '修補更新咗'],
  Repository: ['This repository', '呢個倉庫'], Branch: ['This branch', '呢條分支'], Tag: ['This tag', '呢個標籤'], Patch: ['This patch', '呢個修補'],
  Node: ['From this node', '來自呢個節點'], HasFile: ['The commit has this file', '提交有呢個檔案'],
  And: ['All of these', '全部都要'], Or: ['Any of these', '其中一個'], Not: ['None of these', '一個都唔可以'],
};
const VALUE_HINT: Record<string, string> = { rid: 'rad:z…', ref: 'main', oid: 'full 40-character id', nid: 'z6Mk…', file: '.radicle/native.yaml' };

const short = (s: string | null) => (s ? s.slice(0, 7) : '');
function whence(r: CiRun): string {
  const id = short(r.patch);
  if (r.kind === 'patch') return `${tp(say`Patch ${id}`, `修補 ${id}`)}${r.who ? tp(`, by ${r.who}`, `，${r.who} 提交`) : ''}`;
  return `${r.branch ?? ''}, ${short(r.commit)}${r.who ? tp(`, by ${r.who}`, `，${r.who}`) : ''}`;
}
const when = (at: string) => { const d = new Date(at.replace(' ', 'T')); return Number.isNaN(d.getTime()) ? at : d.toLocaleString(); };

function startPolling(update: () => void) {
  if (timer) return;
  const tick = () => { if (!document.querySelector('.ci-page')) { clearInterval(timer!); timer = null; return; } refreshCi().then(update, update); };
  timer = setInterval(tick, 10_000);
}

async function openRun(id: string, update: () => void) {
  picked = id;
  detail = { id };
  update();
  const d = await runDetails(id);
  detail = 'error' in d ? { id, error: d.error } : { id, ...d };
  update();
}

async function act(op: Record<string, unknown>, done: string, update: () => void) {
  busy = true; update();
  const r = await ciAction(op);
  busy = false;
  toast(r.ok ? (r.output && !r.output.startsWith('{') ? r.output : done) : `${tp('That did not work', '做唔到')}: ${r.error ?? r.output}`, r.ok ? {} : { tone: 'error', timeout: 9000 });
  await refreshCi();
  update();
  return r.ok;
}

function again(r: CiRun, update: () => void) {
  const op = r.kind === 'patch' && r.patch ? { op: 'ci-trigger', rid: r.rid, patch: r.patch } : { op: 'ci-trigger', rid: r.rid, branch: r.branch ?? 'main', commit: r.commit };
  return act(op, tp('The run is in the queue.', '已經排咗隊。'), update);
}

function runRow(r: CiRun, update: () => void): TemplateResult {
  return html`<li><button type="button" class="ci-run" aria-pressed=${picked === r.id} @click=${() => openRun(r.id, update)}>
    ${verdictBadge(verdict(r))}
    <span class="grow"><strong data-user-text>${r.repo || r.rid}</strong><span class="muted" data-user-text>${whence(r)}</span></span>
    <span class="muted">${r.timedOut ? tp('Took too long', '超時') : ''}</span><time class="muted">${when(r.at)}</time></button></li>`;
}

function runPanel(update: () => void): TemplateResult {
  if (!detail) return card(empty(tp('Choose a run to see its log.', '揀一個運行睇記錄。'), 'fact_check'));
  const r = detail.run ?? ci.runs.find((x) => x.id === detail!.id);
  if (detail.error) return card(html`<p class="error">${detail.error}</p>`);
  if (!r) return card(progress());
  const v = verdict(r);
  const full = r.adapterRunId && !isDemo() ? `/ci-logs/${encodeURIComponent(r.adapterRunId)}/log.html` : null;
  return card(html`<h2 class="md-typescale-title-large">${verdictBadge(v)} ${r.kind === 'patch' ? tp(say('Patch'), '修補') : r.branch} ${short(r.commit)}</h2>
    <dl class="facts">
      <dt>${tp('Repository', '倉庫')}</dt><dd data-user-text>${r.repo} <code>${r.rid}</code></dd>
      <dt>${tp('Commit', '提交')}</dt><dd><code>${r.commit ?? '—'}</code></dd>
      ${r.patch ? html`<dt>${tp(say('Patch'), '修補')}</dt><dd><code>${r.patch}</code></dd>` : nothing}
      <dt>${tp('Run id', '運行編號')}</dt><dd><code>${r.id}</code></dd>
      <dt>${tp('Job record', '工作記錄')}</dt><dd>${r.job ? html`<code>${r.job}</code> ${tp('saved on the commit, so others see it', '存咗喺提交度，人哋都睇到')}` : tp('none', '冇')}</dd>
      <dt>${tp('Started', '開始')}</dt><dd>${when(r.at)}</dd>
    </dl>
    ${detail.log === undefined ? progress() : detail.log ? html`<pre class="ci-log" tabindex="0" aria-label=${tp('Run log', '運行記錄')} data-user-text>${detail.log}</pre>` : html`<p class="muted">${detail.note ?? ''}</p>`}
    <div class="row">
      ${btn(tp('Run again', '再運行'), () => again(r, update), { kind: 'filled', icon: 'replay', disabled: !canAct() || busy || !r.commit, why: WHY_NO_BRIDGE })}
      ${v === 'running' ? btn(tp('Stop this run', '停止呢個運行'), () => act({ op: 'ci-stop-run', id: r.id }, tp('Asked the broker to stop the run.', '叫咗 broker 停。'), update), { kind: 'outlined', icon: 'stop' }) : nothing}
      ${full ? html`<a class="plain-link" href=${full} target="_blank" rel="noreferrer">${tp('Open the full log', '開完整記錄')}</a>` : nothing}
      ${btn(tp('Show again', '重新載入'), () => openRun(r.id, update), { kind: 'text', icon: 'refresh' })}
    </div>`);
}

function byHandForm(update: () => void): TemplateResult | typeof nothing {
  if (!byHand) return nothing;
  const f = byHand;
  const ok = /^rad:z/.test(f.rid) && /^[0-9a-f]{40}$/.test(f.commit);
  return card(html`<h2 class="md-typescale-title-medium">${tp('Run by hand', '手動運行')}</h2>
    <p class="help">${tp('Adds a run to the broker queue for one commit of a repository on this host.', '幫呢部主機上嘅倉庫，排一個提交嘅運行。')}</p>
    ${select(tp('Repository', '倉庫'), f.rid, repos.map((r) => [r.rid, `${r.name} (${r.rid.slice(4, 12)}…)`]), (v) => { f.rid = v; const repo = repos.find((x) => x.rid === v); if (repo) f.branch = repo.defaultBranch ?? 'main'; update(); }, 'ci-hand-repo')}
    ${textField(tp('Branch', '分支'), f.branch, (v) => { f.branch = v.trim(); update(); })}
    ${textField(tp('Commit (full id)', '提交（完整編號）'), f.commit, (v) => { f.commit = v.trim(); update(); }, { placeholder: '40 hexadecimal characters' })}
    <div class="row">${btn(tp('Run', '運行'), async () => { if (await act({ op: 'ci-trigger', rid: f.rid, branch: f.branch || 'main', commit: f.commit }, tp('The run is in the queue.', '已經排咗隊。'), update)) { byHand = null; update(); } }, { icon: 'play_arrow', disabled: !ok || busy, why: tp('Pick a repository and give the full commit id.', '揀倉庫，填完整提交編號。') })}
    ${btn(tp('Cancel', '取消'), () => { byHand = null; update(); }, { kind: 'text' })}</div>`, 'ci-hand');
}

function runsView(update: () => void): TemplateResult {
  const m = matcher(search);
  const list = ci.runs.filter((r) => m.test(`${r.repo} ${r.rid} ${r.branch ?? ''} ${r.commit ?? ''} ${r.patch ?? ''} ${r.who ?? ''} ${verdict(r)}`));
  return html`${byHandForm(update)}${searchBox(tp('Find a run', '搵運行'), search, update)}
    <div class="ci-split">
      ${card(list.length ? html`<p class="muted">${list.length} ${tp(list.length === 1 ? 'run' : 'runs', '個運行')}</p><ul class="ci-runs">${list.map((r) => runRow(r, update))}</ul>`
        : empty(ci.runs.length ? tp('No run matches.', '冇運行符合。') : tp('No runs yet. A push to a repository with .radicle/native.yaml starts one, or use Run by hand.', '未有運行。推送有 .radicle/native.yaml 嘅倉庫就會開始，或者用手動運行。'), 'fact_check'), 'ci-list')}
      ${runPanel(update)}
    </div>`;
}

// --- Settings ---
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const lines = (m: Record<string, string>) => Object.entries(m).map(([k, v]) => `${k}=${v}`).join('\n');
const unlines = (text: string) => Object.fromEntries(text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.indexOf('='); return i < 0 ? [l, ''] : [l.slice(0, i).trim(), l.slice(i + 1)]; }));
const newFilter = (kind: FilterKind): Filter => (FILTER_VALUE[kind] === 'list' ? { kind, of: [{ kind: 'Allow' }] } : FILTER_VALUE[kind] === 'none' ? { kind } : { kind, value: '' });
const kindOptions = (Object.keys(FILTER_NAMES) as FilterKind[]).map((k): [string, string] => [k, tp(say(FILTER_NAMES[k][0]), FILTER_NAMES[k][1])]);

function filterEditor(list: Filter[], i: number, update: () => void, depth: number, path: string): TemplateResult {
  const f = list[i];
  const type = FILTER_VALUE[f.kind];
  return html`<li class="ci-filter" style="--depth:${depth}">
    <div class="row">
      ${select(tp('When', '幾時'), f.kind, kindOptions, (v) => { list[i] = newFilter(v as FilterKind); update(); }, `ci-f-${path}`)}
      ${type !== 'none' && type !== 'list' ? textField(tp('Value', '值'), f.value ?? '', (v) => { f.value = v.trim(); update(); }, { placeholder: VALUE_HINT[type] }) : nothing}
      ${iconBtn('delete', tp('Remove this filter', '刪除呢個條件'), () => { list.splice(i, 1); update(); }, list.length < 2 && depth === 0)}
    </div>
    ${type === 'list' ? html`<ul class="ci-filters">${f.of!.map((_, j) => filterEditor(f.of!, j, update, depth + 1, `${path}-${j}`))}</ul>
      ${depth < 5 ? btn(tp('Add a condition inside', '加入內層條件'), () => { f.of!.push({ kind: 'DefaultBranch' }); update(); }, { kind: 'text', icon: 'add' }) : nothing}` : nothing}
  </li>`;
}

function settingsView(update: () => void): TemplateResult {
  const s = ci.status;
  if (!s) return card(empty(tp('The host has not answered yet.', '主機未有回應。'), 'cloud_off'));
  draft ??= clone(s.settings);
  const d = draft;
  const names = d.adapters.map((a) => a.name);
  return html`<div class="ci-split">
  <div class="stack">
    ${card(html`<h2 class="md-typescale-title-medium">${tp('Broker', 'Broker')}</h2>
      ${toggle(tp('Run Radicle CI on this host', '喺呢部主機運行 Radicle CI'), s.enabled && s.running, (on) => act({ op: 'ci-on', on }, on ? tp('The broker is running.', 'Broker 開咗。') : tp('The broker is off.', 'Broker 熄咗。'), update),
        tp('Starts radicle-ci-broker on this host. It reacts to pushes that arrive from other computers, not to pushes made on this host.', '喺呢部主機開 radicle-ci-broker。佢只會回應由其他電腦傳嚟嘅推送，唔係喺呢部主機做嘅推送。'), 'ci-switch')}
      <dl class="facts">
        <dt>${tp('Broker', 'Broker')}</dt><dd>${s.versions.cib ?? tp('not installed on this host', '呢部主機冇安裝')}</dd>
        <dt>${tp('Native adapter', 'Native adapter')}</dt><dd>${s.versions.native ?? tp('not installed', '冇安裝')}</dd>
        <dt>${tp('Waiting events', '等緊嘅事件')}</dt><dd>${s.queue ?? '—'}</dd>
        <dt>${tp('Settings file', '設定檔')}</dt><dd><code>${s.config}</code></dd>
        ${s.lastExit && !s.running ? html`<dt>${tp('Last stop', '上次停止')}</dt><dd>${s.lastExit.error ?? `exit ${s.lastExit.code ?? ''}`}</dd>` : nothing}
      </dl>
      <p class="ci-warn">${icon('gpp_maybe')}<span>${tp('The native adapter runs the shell part of .radicle/native.yaml on this computer, without isolation. Only let trusted pushes start it.', 'Native adapter 會喺呢部電腦直接運行 .radicle/native.yaml 嘅 shell，冇隔離。只准信得過嘅推送啟動佢。')}</span></p>
      <div class="row">${btn(brokerLog === null ? tp('Show the broker log', '睇 broker 記錄') : tp('Hide the broker log', '收埋 broker 記錄'), async () => {
        if (brokerLog !== null) { brokerLog = null; update(); return; }
        const r = await ciAction({ op: 'ci-log', lines: 300 }); brokerLog = r.ok ? r.output : r.error ?? ''; update();
      }, { kind: 'text', icon: 'article' })}</div>
      ${brokerLog !== null ? html`<pre class="ci-log" tabindex="0" data-user-text>${brokerLog || tp('Nothing written yet.', '未有記錄。')}</pre>` : nothing}`)}
    ${card(html`<h2 class="md-typescale-title-medium">${tp('Limits and records', '限制同記錄')}</h2>
      ${textField(tp('Longest run', '最長運行時間'), d.max_run_time, (v) => { d.max_run_time = v.trim(); update(); }, { supporting: tp('A number and s, min or h, such as 1h', '數字加 s、min 或 h，例如 1h') })}
      ${select(tp('Runs at once', '同時運行'), String(d.concurrent_adapters), Array.from({ length: 16 }, (_, i): [string, string] => [String(i + 1), tp(`${i + 1}, at most one per repository`, `${i + 1} 個，每個倉庫最多一個`)]), (v) => { d.concurrent_adapters = Number(v); update(); }, 'ci-at-once')}
      ${textField(tp('Report the queue length every', '每隔幾耐報告隊列'), d.queue_len_interval, (v) => { d.queue_len_interval = v.trim(); update(); })}
      ${toggle(tp('Write job records', '寫工作記錄'), d.update_job_cobs, (v) => { d.update_job_cobs = v; update(); }, tp('Saves each result on the commit as a job record (xyz.radworks.job), so everyone with the repository sees it.', '將每個結果存成提交上嘅工作記錄（xyz.radworks.job），有呢個倉庫嘅人都睇到。'))}
      ${textField(tp('Description on the report page', '報告頁描述'), d.description, (v) => { d.description = v; update(); }, { multiline: true, rows: 2 })}`)}
  </div>
  <div class="stack">
    ${card(html`<h2 class="md-typescale-title-medium">${tp('Adapters', 'Adapters')}</h2>
      ${d.adapters.map((a, i) => html`<details class="ci-adapter" ?open=${d.adapters.length === 1}><summary><strong data-user-text>${a.name}</strong> <code>${a.command}</code> <span class="muted">${tp(`used by ${d.triggers.filter((t) => t.adapter === a.name).length} triggers`, `${d.triggers.filter((t) => t.adapter === a.name).length} 個觸發用緊`)}</span></summary>
        ${textField(tp('Name', '名'), a.name, (v) => { const old = a.name; a.name = v.trim(); d.triggers.forEach((t) => { if (t.adapter === old) t.adapter = a.name; }); update(); })}
        ${textField(tp('Command', '指令'), a.command, (v) => { a.command = v.trim(); update(); }, { supporting: tp('A program name or full path, without options', '程式名或者完整路徑，唔好加選項') })}
        ${textField(tp('Environment, one NAME=value a line', '環境變數，每行一個 NAME=value'), lines(a.env), (v) => { a.env = unlines(v); update(); }, { multiline: true, rows: 3 })}
        ${textField(tp('Secret environment, one NAME=value a line', '秘密環境變數，每行一個 NAME=value'), lines(a.sensitive_env), (v) => { a.sensitive_env = unlines(v); update(); }, { multiline: true, rows: 2, supporting: a.secrets?.length ? tp(`Set: ${a.secrets.join(', ')}. Leave a value empty to keep it; the host never sends it back.`, `已設定：${a.secrets.join('、')}。留空就保留，主機唔會send返出嚟。`) : tp('Never written to the log.', '唔會寫入記錄。') })}
        ${d.adapters.length > 1 ? btn(tp('Remove this adapter', '刪除呢個 adapter'), () => { d.adapters.splice(i, 1); d.triggers = d.triggers.filter((t) => t.adapter !== a.name); update(); }, { kind: 'text', icon: 'delete' }) : nothing}
      </details>`)}
      ${btn(tp('Add adapter', '加 adapter'), () => { let n = 2; while (names.includes(`adapter${n}`)) n++; d.adapters.push({ name: `adapter${n}`, command: '', env: {}, sensitive_env: {} }); update(); }, { kind: 'text', icon: 'add' })}`)}
    ${card(html`<h2 class="md-typescale-title-medium">${tp('When to run', '幾時運行')}</h2>
      <p class="help">${tp('Each trigger runs its adapter when any of its filters allows the event.', '每個觸發喺任何一個條件准許時運行佢嘅 adapter。')}</p>
      ${d.triggers.map((t, i) => html`<div class="ci-trigger">
        <div class="row">${select(tp('Adapter', 'Adapter'), t.adapter, names.map((n): [string, string] => [n, n]), (v) => { t.adapter = v; update(); }, `ci-t-${i}`)}
          ${iconBtn('delete', tp('Remove this trigger', '刪除呢個觸發'), () => { d.triggers.splice(i, 1); update(); })}</div>
        <ul class="ci-filters">${t.filters.map((_, j) => filterEditor(t.filters, j, update, 0, `${i}-${j}`))}</ul>
        ${btn(tp('Add another filter', '加多個條件'), () => { t.filters.push({ kind: 'DefaultBranch' }); update(); }, { kind: 'text', icon: 'add' })}
      </div>`)}
      ${btn(tp('Add trigger', '加觸發'), () => { d.triggers.push({ adapter: names[0], filters: [{ kind: 'And', of: [{ kind: 'HasFile', value: '.radicle/native.yaml' }, { kind: 'DefaultBranch' }] }] }); update(); }, { kind: 'text', icon: 'add' })}`)}
    ${card(html`<h2 class="md-typescale-title-medium">${tp('In each repository', '喺每個倉庫')}</h2>
      <p class="help">${tp('The native adapter runs the shell part of this file with bash, stopping at the first error.', 'Native adapter 用 bash 運行呢個檔案嘅 shell 部分，第一個錯誤就停。')}</p>
      <pre class="ci-log">.radicle/native.yaml
shell: |
  cargo build
  cargo test --workspace</pre>`)}
    <div class="row sticky-actions">
      ${btn(tp('Save to the broker settings', '儲存去 broker 設定'), () => act({ op: 'ci-save', settings: d }, tp('Saved. A running broker was started again with them.', '已儲存。運行緊嘅 broker 已經用新設定重新開始。'), update).then((ok) => { if (ok) { draft = null; update(); } }), { icon: 'save', important: true, disabled: !canAct() || busy, why: WHY_NO_BRIDGE })}
      ${btn(tp('Undo changes', '取消修改'), () => { draft = null; update(); }, { kind: 'text' })}
      ${btn(tp('Back to the safe defaults', '還原安全預設'), async () => { const r = await ciAction({ op: 'ci-defaults' }); if (r.ok) { draft = JSON.parse(r.output); update(); } }, { kind: 'text', icon: 'restart_alt' })}
    </div>
  </div></div>`;
}

export function ciView(update: () => void): TemplateResult {
  if (!ci.at && !ci.loading) refreshCi().then(update, update);
  startPolling(update);
  const s = ci.status;
  const state = !s ? (ci.loading ? tp('Asking the host…', '問緊主機…') : ci.error || tp('Radicle CI needs a host with rad.', 'Radicle CI 要有 rad 嘅主機。'))
    : !s.installed ? tp('radicle-ci-broker is not installed on this host. The Docker host and the appliance have it.', '呢部主機冇 radicle-ci-broker。Docker 主機同 appliance 有。')
      : s.running ? tp(`The broker is running. ${s.settings.adapters.length} adapters, ${s.settings.concurrent_adapters} runs at once, one per repository.`, `Broker 運行緊。${s.settings.adapters.length} 個 adapter，同時 ${s.settings.concurrent_adapters} 個運行，每個倉庫一個。`)
        : tp('The broker is off. Switch it on under the Settings chip below.', 'Broker 熄咗。喺下面設定分頁開佢。');
  return html`<div class="ci-page">${pageHeader(tp('Radicle CI', 'Radicle 自動測試'), state, html`
      ${btn(tp('Run by hand', '手動運行'), () => { view = 'runs'; byHand = { rid: repos[0]?.rid ?? '', branch: repos[0]?.defaultBranch ?? 'main', commit: '' }; update(); api.repos('all').then((r) => { repos = r; if (byHand && !byHand.rid && r[0]) { byHand.rid = r[0].rid; byHand.branch = r[0].defaultBranch ?? 'main'; } update(); }, () => {}); }, { important: true, icon: 'play_arrow', disabled: !canAct(), why: WHY_NO_BRIDGE })}
      ${btn(tp('Refresh', '重新整理'), () => refreshCi().then(update, update), { kind: 'text', icon: 'refresh' })}`)}
    <div class="row section-picker" role="group" aria-label=${tp('Radicle CI sections', 'Radicle CI 分頁')}>
      ${chip(tp('Runs', '運行'), view === 'runs', () => { view = 'runs'; update(); })}
      ${chip(tp('Settings', '設定'), view === 'settings', () => { view = 'settings'; update(); })}
    </div>
    ${view === 'runs' ? runsView(update) : settingsView(update)}</div>`;
}

/** Opens the page on one section, for links from settings search and the palette. */
export function showCi(v: View): void { view = v; }

/** The Radicle CI status of one commit, where the app shows commits and patch revisions. Nothing when no job ran. */
export function ciMark(rid: string, sha: string): TemplateResult | typeof nothing {
  const v = commitVerdict(jobsFor(rid, redraw), sha);
  if (!v) return nothing;
  return html`<a class="ci-mark" href="#/ci" title=${tp('Radicle CI', 'Radicle 自動測試')}>${verdictBadge(v)}</a>`;
}
