import { restartPrompt } from '../node/restart';
// "Your server" in the GitHub layout: mirrored repositories with a form to add one, the connected
// servers, and a side column with its state. Every button runs the same host action as the Radicle
// page. Anything rad did not say clearly is left out, not guessed.
import { nothing, TemplateResult } from 'lit';
import { api, apiBase, isDemo, RepoSummary, shortId } from '../../api';
import { load } from '../../load';
import { btn, select, textField, toggle } from '../../c';
import { canAct, runBridge, WHY_NO_BRIDGE } from '../../bridge';
import { confirm, superConfirm, toast } from '../../ui';
import { card, empty } from '../parts';
import { parseFollowPolicies, parseRunning, parseSeedPolicies, parseSessions, parseStatus, Session } from '../../parse/network';
import { act, copyValue, redraw, reload, whyNoHost } from '../node/shared';
import { extraPanels, connectForm, startNode, stopNode } from '../node/peers';
import { ridPath } from '../repo/common';
import { html, say } from '../../words';
import { bi } from './l';

const RID = /^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const add = { rid: '', scope: 'followed' as 'all' | 'followed' };
const SHOWN = 3;
let allSessions = false;

const host = async (op: Parameters<typeof runBridge>[0]) => { const r = await runBridge(op); if (!r.ok) throw new Error(r.error || r.output); return r.output; };

/** Reads one host answer and draws nothing while it loads, or when it cannot be read. */
function fact<T>(key: string, get: () => Promise<T>, view: (v: T) => unknown): unknown {
  return canAct() ? load(`people:${key}`, () => get().catch(() => null), (v) => (v === null ? html`` : html`${view(v)}`), () => html``) : nothing;
}

/** What `rad sync status` shows for one repository: all copies the same, some behind, or unclear. */
export function syncState(output: string): 'same' | 'behind' | '' {
  if (/out[- ]of[- ]sync|\bbehind\b/i.test(output)) return 'behind';
  return /(?<![-\w])synced\b/i.test(output) ? 'same' : '';
}

function status(run: (s: ReturnType<typeof parseStatus>) => unknown): unknown {
  return fact('status-hub', async () => {
    const r = await runBridge({ op: 'status' });
    const text = `${r.output}\n${r.error ?? ''}`;
    return r.ok ? parseStatus(text) : { state: parseRunning(text), nid: '', listening: '' };
  }, run);
}

export function serverHeaderActions(): TemplateResult {
  return html`${status((s) => html`${s.state !== 'running' ? btn(bi('Start server', '啟動伺服器'), () => startNode(), { icon: 'play_arrow' }) : nothing}
    ${s.state === 'running' ? btn(bi('Restart server', '重新啟動伺服器'), () => restartPrompt(), { kind: 'tonal', icon: 'restart_alt' }) : nothing}
    ${s.state !== 'stopped' ? btn(bi('Stop server', '停止伺服器'), () => stopNode(), { kind: 'outlined', icon: 'stop' }) : nothing}`)}`;
}

async function mirror() {
  if (!RID.test(add.rid)) { toast(bi('A repository ID starts with rad:z.', '倉庫 ID 以 rad:z 開頭。'), { tone: 'error' }); return; }
  if (await act({ op: 'seed', rid: add.rid, scope: add.scope }, bi('Mirroring started', '開始鏡像'), 'hub-mirrored', 'seeds')) { add.rid = ''; redraw(); }
}

const scopeName = (scope: string) => (scope === 'all' ? bi('everyone', '所有人') : bi('maintainers and people you follow', '維護者同你追蹤嘅人'));

function mirroredRow(r: RepoSummary, scope: string): TemplateResult {
  return html`<li><div class="grow"><a class="hub-repo-name" href=${ridPath(r.rid, 'source')} data-user-text>${r.name}</a>
      <span class="help">${r.visibility === 'private' ? bi('Private.', '私人。') : bi(`${r.seeding} ${r.seeding === 1 ? 'mirror' : 'mirrors'}.`, `${r.seeding} 個鏡像。`)}
        ${scope ? bi(`Branches from: ${scopeName(scope)}.`, `分支來自：${scopeName(scope)}。`) : ''}</span></div>
    ${fact(`hub-sync:${r.rid}`, () => host({ op: 'sync-status', rid: r.rid }), (out) => {
      const s = syncState(out);
      return s ? html`<span class="hub-pill ${s === 'same' ? 'accept' : 'reject'}">${s === 'same' ? bi('Up to date', '已經最新') : bi('Some copies are behind', '有啲副本落後')}</span>` : nothing;
    })}
    ${btn(bi('Stop mirroring', '停止鏡像'), async () => {
      if (await superConfirm(say('this repository on this node'), r.name, bi('Stop mirroring', '停止鏡像'))) await act({ op: 'unseed', rid: r.rid }, bi('Stopped mirroring', '停咗鏡像'), 'hub-mirrored', 'seeds');
    }, { kind: 'text', disabled: !canAct() })}</li>`;
}

function mirrored(): TemplateResult {
  const list = (scopes: Map<string, string>) => load('people:hub-mirrored', () => api.repos('all'), (repos) => html`
    <h2>${bi('Mirrored repositories', '鏡像緊嘅倉庫')} <span class="count-pill">${repos.length}</span></h2>
    <form class="row hub-mirror-form" @submit=${(e: Event) => { e.preventDefault(); void mirror(); }}>
      ${textField(bi('Mirror a repository', '鏡像一個倉庫'), add.rid, (v) => (add.rid = v.trim()), { placeholder: 'rad:z…' })}
      ${select(bi('Copy branches from', '複製邊個嘅分支'), add.scope, [['followed', bi('Maintainers and people I follow', '維護者同我追蹤嘅人')], ['all', bi('Everyone', '所有人')]], (v) => (add.scope = v as 'all' | 'followed'))}
      ${btn(bi('Mirror', '鏡像'), () => void mirror(), { icon: 'add', disabled: !canAct(), why: WHY_NO_BRIDGE })}</form>
    ${repos.length ? html`<ul class="hub-rows">${repos.map((r) => mirroredRow(r, scopes.get(r.rid) ?? ''))}</ul>` : html`<p class="muted">${bi('Your server mirrors nothing yet.', '你部伺服器未鏡像任何嘢。')}</p>`}`);
  return card(html`${canAct() ? load('people:seeds-hub', () => runBridge({ op: 'seed-list' }), (r) => list(new Map(r.ok ? parseSeedPolicies(r.output).filter((p) => p.policy === 'allow').map((p) => [p.id, p.scope]) : [])), () => list(new Map())) : list(new Map())}`);
}

function sessionTable(sessions: Session[], names: Map<string, string>): TemplateResult {
  if (!sessions.length) return empty(bi('No other server is connected yet.', '未有其他伺服器連上。'), 'link_off');
  const shown = allSessions ? sessions : sessions.slice(0, SHOWN);
  return html`<div class="table-wrap"><table class="data-table stack"><caption class="sr-only">${bi('Connected servers', '已連接嘅伺服器')}</caption>
    <thead><tr><th scope="col">${bi('Server', '伺服器')}</th><th scope="col">${bi('Address', '地址')}</th><th scope="col">${bi('Connected for', '連咗幾耐')}</th></tr></thead>
    <tbody>${shown.map((s) => html`<tr><td data-label=${bi('Server', '伺服器')} data-user-text title=${s.nid}>${names.get(s.nid) || shortId(s.nid)}</td>
      <td data-label=${bi('Address', '地址')}>${s.direction === 'inbound' || !s.address ? bi('Connected to you', '對方連上嚟') : html`<code>${s.address}</code>`}</td>
      <td data-label=${bi('Connected for', '連咗幾耐')}>${s.state === 'connected' ? s.since || bi('Unknown', '唔清楚') : bi('Not connected', '未連上')}</td></tr>`)}</tbody></table></div>
    ${sessions.length > SHOWN ? btn(allSessions ? bi('Show fewer', '收起') : bi(`Show all ${sessions.length}`, `全部 ${sessions.length} 個`), () => { allSessions = !allSessions; redraw(); }, { kind: 'text' }) : nothing}`;
}

function connected(): TemplateResult {
  const view = (names: Map<string, string>) => load('people:sessions-hub', () => host({ op: 'node-sessions' }), (out) => {
    const list = parseSessions(out);
    return html`<h2>${bi('Connected servers', '已連接嘅伺服器')} <span class="count-pill">${list.length}</span></h2>${sessionTable(list, names)}`;
  });
  return card(html`${canAct()
    ? load('people:follows-hub', () => runBridge({ op: 'follow-list' }), (r) => view(new Map(r.ok ? parseFollowPolicies(r.output).filter((p) => p.label).map((p) => [p.id.replace(/^did:key:/, ''), p.label]) : [])), () => view(new Map()))
    : html`<h2>${bi('Connected servers', '已連接嘅伺服器')}</h2>${whyNoHost()}`}
    <div class="hub-connect">${connectForm(bi('Server address', '伺服器地址'), bi('Connect', '連接'))}</div>`);
}

function runsOn(): string {
  let name = '';
  try { name = new URL(apiBase() || location.origin).hostname; } catch { /* a file page has no host */ }
  return !name || ['localhost', '127.0.0.1', '[::1]'].includes(name) ? bi('This computer', '呢部電腦') : name;
}

function statusCard(): TemplateResult {
  return card(html`<h2>${bi('Status', '狀態')}</h2>
    ${canAct() ? status((s) => html`<p role="status" class="hub-online"><span class="hub-dot ${s.state === 'running' ? 'on' : ''}" aria-hidden="true"></span>
        ${s.state === 'running' ? bi('Online', '在線') : s.state === 'stopped' ? bi('Offline', '離線') : bi('Unknown', '唔清楚')}</p>
      <dl class="hub-dl">${fact('self-hub', () => host({ op: 'self' }), (out) => { const name = /^Alias\s+(\S+)/m.exec(out as string)?.[1]; return name ? html`<dt>${bi('Name', '名稱')}</dt><dd data-user-text>${name}</dd>` : nothing; })}
        <dt>${bi('Runs on', '行喺')}</dt><dd>${isDemo() ? bi('Sample data', '示範資料') : runsOn()}</dd>
        ${s.nid ? html`<dt>${bi('Server ID', '伺服器 ID')}</dt><dd>${copyValue(s.nid, 'Server ID')}</dd>` : nothing}</dl>
      ${s.nid ? html`<p class="help">${bi('Your server and your account share one key, so the IDs match.', '伺服器同你嘅帳戶用同一條鎖匙，所以 ID 一樣。')}</p>` : nothing}`)
    : whyNoHost()}
    ${btn(bi('Check again', '再檢查'), () => reload('status'), { kind: 'text', icon: 'refresh' })}`);
}

/** The default for repositories nobody chose. rad's own default, when the key is absent, is not to mirror. */
function automatic(): unknown {
  return fact('config-hub', () => host({ op: 'node-config' }), (out) => {
    let on: boolean;
    try { const c = JSON.parse(out as string); on = (c.seedingPolicy?.default ?? c.node?.seedingPolicy?.default) === 'allow'; } catch { return nothing; }
    return card(html`<h2>${bi('Automatic mirroring', '自動鏡像')}</h2>
      ${toggle(bi('Mirror every public repository it hears about', '聽到有公開倉庫就鏡像'), on, (v) => void (async () => {
        const ok = !v || await confirm(bi('Mirror everything?', '全部都鏡像？'), bi('Your server will copy and share every public repository it hears about. This can fill the disk.', '伺服器聽到有公開倉庫就抄落嚟再分享，硬碟可能會爆。'), bi('Turn on', '開啟'));
        if (ok) { if (await act({ op: 'seeding-default', policy: v ? 'allow' : 'block' }, bi('Saved. Restart the server to apply it.', '儲咗。重新啟動伺服器先生效。'), 'config', 'config-hub')) restartPrompt(true); }
        else reload('config');
      })(), on ? bi('On. A change needs a restart.', '開咗。改完要重新啟動。') : bi('Off: only what you choose.', '關咗：只鏡像你揀嘅。'))}`);
  });
}

export function serverOverview(): TemplateResult {
  return html`<div class="hub-columns"><div class="hub-main">${mirrored()}${connected()}</div>
    <div class="hub-side">${statusCard()}${automatic()}
      ${card(html`<h2>${bi('When this computer is off', '熄機嗰陣')}</h2><p>${bi('Your public repositories stay reachable from the other servers that mirror them. Private ones are only on your server and the ones you allow.', '公開倉庫照樣可以喺其他鏡像緊佢哋嘅伺服器搵到。私人倉庫只喺你部伺服器同你准許嘅伺服器度。')}</p>`)}</div></div>
    <details class="hub-server-details"><summary>${bi('More about this server', '伺服器嘅其他資料')}</summary>${extraPanels()}</details>`;
}
