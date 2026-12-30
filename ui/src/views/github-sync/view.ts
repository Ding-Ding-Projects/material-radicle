// Sync from GitHub: every repository of the owner's GitHub accounts and organisations, chosen by
// tick, bulk tools or ordered rules, then copied to Radicle by the host from a queue kept on disk.
// Built to the boards GitHub-Sync and GitHub-Sync-Progress (design/tools/boards/sync-storage.mjs).
import { curious } from '../../curious';
import { zh } from '../../cantonese';
import { nothing, TemplateResult } from 'lit';
import { tp } from '../../i18n';
import { btn, chip, icon, iconBtn, plain, select, textField, toggle, disabledWhy } from '../../c';
import { canAct, canGit, checked, runBridge, WHY_NO_BRIDGE } from '../../bridge';
let disks: string[] = [];
let disksAsked = false;
import { formatTime, toast, confirm } from '../../ui';
import { openModal } from '../../modal';
import { newSearch, searchBox, filterBy } from '../../regex/search-box';
import { pageHeader, card, empty } from '../parts';
import { html } from '../../words';
import { bulk, byRules, chosen, GhRepo, humanSize, pattern, preview, Rule, RuleKind, RULE_KINDS } from './rules';
import { busy, change, picks, QueueItem, refreshSync, syncError, syncState, SyncState } from './state';

const search = newSearch();
let owner = '';
let show: 'all' | 'will' | 'out' | 'private' | 'big' = 'all';
let accountsOpen = false;
let token = '';
let apiUrl = '';
let allowText: string | null = null;
let firstAsk = false;

const kindName = (k: RuleKind) => ({ owner: tp('Organisation or account', '機構或帳戶'), name: tp('Name or regex', '名或者規則表達式'), topic: tp('Topic', '主題'), language: tp('Language', '語言'), size: tp('Size', '大細'), visibility: tp('Visibility', '公開定私人'), flag: tp('Fork, archived or template', '分叉、封存或者範本'), pushed: tp('Last push', '最後推送') })[k];

export function ruleText(r: Rule): string {
  const v = r.value.trim() || '…';
  switch (r.kind) {
    case 'owner': return tp(`Every repository of ${v}`, `${v} 嘅所有倉庫`);
    case 'name': return r.regex ? tp(`Name matches ${v}`, `名符合 ${v}`) : tp(`Name contains ${v}`, `名包含 ${v}`);
    case 'topic': return tp(`Topic is ${v}`, `主題係 ${v}`);
    case 'language': return tp(`Language is ${v}`, `語言係 ${v}`);
    case 'size': return r.cmp === 'under' ? tp(`Under ${v} MB`, `細過 ${v} MB`) : tp(`Over ${v} MB`, `大過 ${v} MB`);
    case 'visibility': return v === 'private' ? tp('Private', '私人') : tp('Public', '公開');
    case 'flag': return v === 'archived' ? tp('Archived', '已封存') : v === 'template' ? tp('Templates', '範本') : tp('Forks', '分叉');
    case 'pushed': return r.cmp === 'newer' ? tp(`Pushed in the last ${v} days`, `最近 ${v} 日有推送`) : tp(`Not pushed for ${v} days`, `${v} 日冇推送`);
  }
}

const STATE_TEXT = (i: QueueItem) => ({
  waiting: tp('Waiting', '等緊'), running: tp('Running', '進行緊'), done: tp('Done', '完成'), failed: tp('Failed', '失敗'),
  'needs-split': tp('Needs split', '要拆開'), 'needs-approval': tp('Waits for your yes', '等你批准'), skipped: tp('Left out', '冇包括'), empty: tp('Empty on GitHub', 'GitHub 上面係空嘅'),
})[i.state];
const STEP_TEXT = { fetch: () => tp('Fetch from GitHub', '由 GitHub 攞'), init: () => tp('Make the Radicle repository', '開 Radicle 倉庫'), push: () => tp('Push branches and tags', '推送分支同標籤'), share: () => tp('Share', '分享') };
const TONE: Record<string, string> = { done: 'ok', running: 'open', failed: 'bad', 'needs-split': 'merged', 'needs-approval': 'warn', waiting: 'plain', skipped: 'plain', empty: 'plain' };

const badge = (text: string, tone = 'plain', iconName?: string) => html`<span class="sync-badge" data-tone=${tone}>${iconName && !plain() ? icon(iconName) : nothing}${text}</span>`;
const date = (ms: number) => (ms ? formatTime(ms) : tp('never', '未有'));

/** The sync state shown beside one repository in the list. */
function repoState(s: SyncState, r: GhRepo, on: boolean): TemplateResult {
  const item = [...s.queue.items].reverse().find((i) => i.id === r.id);
  if (item && item.state !== 'skipped' && item.state !== 'done') return badge(STATE_TEXT(item), TONE[item.state]);
  if (s.synced[r.id]) return badge(s.synced[r.id].private ? tp('Private on Radicle', 'Radicle 上面私人') : tp('Synced', '已同步'), 'ok', 'check');
  if (!on) return badge(r.fork ? tp('Left out: fork', '冇包括：分叉') : tp('Left out', '冇包括'));
  if (r.bytes > s.limit) return badge(tp('Over 500 MB: needs split', '超過 500 MB：要拆開'), 'merged', 'call_split');
  return badge(tp('Will sync', '會同步'), 'open');
}

function accountsCard(s: SyncState | null, update: () => void): TemplateResult {
  const accounts = s?.accounts ?? [];
  const add = async () => {
    const err = await change({ op: 'gh-sync-account-add', token, api: apiUrl.trim() || undefined });
    token = '';
    if (err) toast(err, { tone: 'error' }); else { toast(tp('Account added. Its repositories are listed below.', '加咗帳戶，佢啲倉庫喺下面。')); accountsOpen = false; }
    update();
  };
  return card(html`<h2>${tp('GitHub accounts', 'GitHub 帳戶')}</h2>
    <p class="help">${tp('Make a token on GitHub (Settings, Developer settings, Personal access tokens) that can read your repositories and organisations. It is kept encrypted on the host, sent only to GitHub, and never shown again.', '喺 GitHub 整一個可以讀你啲倉庫同機構嘅 token（Settings、Developer settings、Personal access tokens）。佢會加密存喺主機，只會傳去 GitHub，之後唔會再顯示。')}</p>
    ${accounts.length ? html`<ul class="sync-accounts">${accounts.map((a) => html`<li>${icon('account_circle')}<strong data-user-text>${a.login}</strong><span class="help">${a.api === 'https://api.github.com' ? 'github.com' : a.api}</span>
      ${iconBtn('delete', tp(`Remove ${a.login}`, `移除 ${a.login}`), async () => { if (await confirm(tp('Remove this account', '移除帳戶'), tp(`Remove ${a.login} and its saved token? Repositories already on Radicle stay.`, `移除 ${a.login} 同佢嘅 token？已經喺 Radicle 嘅倉庫會留低。`), tp('Remove', '移除'))) { await change({ op: 'gh-sync-account-remove', login: a.login, api: a.api }); update(); } })}</li>`)}</ul>` : nothing}
    <form class="sync-token" @submit=${(e: Event) => { e.preventDefault(); void add(); }}>
      ${textField(tp('GitHub token', 'GitHub token'), token, (v) => { token = v; }, { type: 'password', id: 'gh-sync-token' })}
      ${textField(tp('API address (leave empty for github.com)', 'API 地址（github.com 就唔使填）'), apiUrl, (v) => { apiUrl = v; }, { placeholder: 'https://git.example.org/api/v3' })}
      ${btn(tp('Add account', '加帳戶'), () => void add(), { icon: 'add', disabled: !canAct(), why: WHY_NO_BRIDGE })}
    </form>`, 'sync-card');
}

function noticeBar(s: SyncState): TemplateResult | typeof nothing {
  const n = s.queue.notice;
  if (!n) return nothing;
  const seen = () => void change({ op: 'gh-sync-notice-seen' });
  const text = n.kind === 'resumed'
    ? tp(`The app or the computer stopped during the last sync. It picked up where it stopped: ${n.done ?? 0} of ${n.total ?? 0} were done, and ${n.repo} carried on at "${STEP_TEXT[n.step as keyof typeof STEP_TEXT]?.() ?? n.step}" after checking what was already sent. Nothing was lost.`,
      `上次同步嘅時候個 app 或者部機停咗。佢由停低嘅地方繼續：${n.total ?? 0} 個入面 ${n.done ?? 0} 個已經完成，${n.repo} 檢查完已經傳咗嘅嘢之後喺「${STEP_TEXT[n.step as keyof typeof STEP_TEXT]?.() ?? n.step}」繼續。冇嘢唔見。`)
    : n.kind === 'damaged' ? tp('The saved sync queue was damaged, so it was put aside and a new one started.', '儲低嘅同步隊伍壞咗，所以放埋一邊，開過個新嘅。')
      : tp('The rad command line tool is not available on the host, so the sync waits. It carries on once rad is installed.', '主機冇 rad 指令工具，所以同步等緊。裝好 rad 之後會繼續。');
  return html`<div class="sync-notice" role="status" data-tone=${n.kind === 'resumed' ? 'ok' : 'warn'}>${icon(n.kind === 'resumed' ? 'history' : 'warning')}<p>${text}</p>${btn(tp('Got it', '知道'), seen, { kind: 'text' })}</div>`;
}

function queueCard(s: SyncState, update: () => void): TemplateResult | typeof nothing {
  const items = s.queue.items;
  if (!items.length) return nothing;
  const done = items.filter((i) => i.state === 'done').length;
  const active = items.some((i) => ['waiting', 'running'].includes(i.state));
  const act = (op: `gh-sync-${string}`, extra = {}) => async () => { const err = await change({ op, ...extra }); if (err) toast(err, { tone: 'error' }); update(); };
  return card(html`<div class="sync-head"><h2>${active ? tp(`Syncing ${items.length} repositories`, `同步緊 ${items.length} 個倉庫`) : tp(`Last sync: ${done} of ${items.length} done`, `上次同步：${items.length} 個完成咗 ${done} 個`)}</h2>
      <span class="sync-actions">${s.queue.paused
        ? btn(tp('Carry on', '繼續'), act('gh-sync-resume'), { icon: 'play_arrow', kind: 'tonal' })
        : active ? html`${btn(tp('Pause', '暫停'), act('gh-sync-pause'), { icon: 'pause', kind: 'tonal' })}${btn(s.queue.stopAfter ? tp('Stops after this one', '做完呢個就停') : tp('Stop after this one', '做完呢個就停'), act('gh-sync-stop-after'), { kind: 'text', disabled: s.queue.stopAfter })}` : nothing}</span></div>
    <p class="help">${tp('The app can be closed: the queue keeps its place on the host.', '個 app 可以閂：隊伍喺主機記住位。')} ${s.queue.paused ? tp('Paused.', '暫停咗。') : ''}</p>
    <div class="sync-progress" role="progressbar" aria-label=${tp('Repositories done', '完成咗嘅倉庫')} aria-valuemin="0" aria-valuemax=${items.length} aria-valuenow=${done}><i style=${`width:${Math.round((done / items.length) * 100)}%`}></i></div>
    ${active ? curious(() => ({ job: 'Syncing with GitHub', state: s.queue.paused ? 'paused' : 'running', done, total: items.length, unit: 'repositories',
      stages: items.map((i, n) => ({ stage: `Repository ${n + 1}`, state: i.state === 'done' ? 'done' as const : i.state === 'failed' ? 'failed' as const : i.state === 'running' ? 'running' as const : 'waiting' as const, done: i.steps.filter((x) => x.state === 'done').length, total: i.steps.length, unit: 'steps' })) })) : nothing}
    <ul class="sync-queue">${items.map((i) => html`<li data-s=${i.state}>
      <div class="grow"><strong data-user-text>${i.fullName}</strong>${i.private ? badge(tp('Private', '私人'), 'warn', 'lock') : nothing}
        <ol class="sync-steps" aria-label=${tp('Steps', '步驟')}>${i.steps.map((st) => html`<li data-s=${st.state} title=${zh(st.note ?? '')}>${STEP_TEXT[st.name]()}${st.state === 'done' ? ' ✓' : st.state === 'started' ? ' …' : st.state === 'failed' ? ' ✗' : ''}</li>`)}</ol>
        ${i.steps.filter((st) => st.note && st.state === 'done').slice(-1).map((st) => html`<span class="help">${zh(st.note)}</span>`)}
        ${i.error ? html`<span class="help sync-error">${zh(i.error)}</span>` : nothing}
        ${i.state === 'needs-approval' ? html`<span class="row">${tp('This GitHub repository is private. It becomes a private Radicle repository that is never shared publicly; only the computers you allow can fetch it.', '呢個 GitHub 倉庫係私人嘅。佢會變成私人 Radicle 倉庫，唔會公開分享，只有你准嘅電腦先攞得到。')}
          ${btn(tp('Sync it privately', '私人同步'), act('gh-sync-approve', { id: i.id, yes: true }), { kind: 'tonal', icon: 'lock' })}${btn(tp('Leave it out', '唔包括'), act('gh-sync-approve', { id: i.id, yes: false }), { kind: 'text' })}</span>` : nothing}
      </div>
      <span class="help">${humanSize(i.bytes)}</span>${badge(STATE_TEXT(i), TONE[i.state])}
      ${['failed', 'skipped', 'needs-split'].includes(i.state) ? iconBtn('replay', tp(`Try ${i.fullName} again`, `再試 ${i.fullName}`), act('gh-sync-retry', { id: i.id })) : nothing}</li>`)}</ul>
    <details class="sync-log"><summary>${tp('Log', '紀錄')}</summary><pre>${s.queue.log.map((l) => `${formatTime(l.at, { date: false, seconds: true })} ${l.text}`).join('\n')}</pre></details>`, 'sync-card');
}

function settingsCards(s: SyncState, update: () => void): TemplateResult {
  if (!disksAsked) { disksAsked = true; void runBridge({ op: 'storage-list' }).then((r) => { try { disks = (JSON.parse(r.output) as { name: string }[]).map((d) => d.name); } catch { /* none */ } update(); }); }
  const set = async (patch: Record<string, unknown>) => { const err = await change({ op: 'gh-sync-settings', ...patch }); if (err) toast(err, { tone: 'error' }); update(); };
  const allow = allowText ?? s.settings.allow.join('\n');
  const waiting = s.queue.items.filter((i) => ['waiting', 'needs-approval'].includes(i.state)).length;
  const running = s.queue.items.filter((i) => i.state === 'running').length;
  return html`<div class="sync-cards">
    ${card(html`<h2>${tp('Private repositories', '私人倉庫')}</h2>
      <p class="help">${tp('A private GitHub repository becomes a private Radicle repository (rad init --private). It is never shared publicly, and only the computers on the allow list can fetch it.', '私人 GitHub 倉庫會變成私人 Radicle 倉庫（rad init --private）。佢唔會公開分享，只有准許名單上面嘅電腦先攞得到。')}</p>
      ${toggle(tp('Sync private repositories', '同步私人倉庫'), s.settings.syncPrivate, (on) => void set({ syncPrivate: on }), undefined, 'gh-sync-private')}
      ${toggle(tp('Ask before each new private one', '每個新嘅私人倉庫都問一次'), s.settings.askPrivate, (on) => void set({ askPrivate: on }), undefined, 'gh-sync-ask')}
      ${textField(tp('Computers allowed to fetch them, one did:key: id per line', '准攞嘅電腦，每行一個 did:key: id'), allow, (v) => { allowText = v; }, { multiline: true, rows: 3, id: 'gh-sync-allow' })}
      ${btn(tp('Save the allow list', '儲存准許名單'), () => { const list = allow.split(/[\s,]+/).filter(Boolean); allowText = null; void set({ allow: list }); }, { kind: 'text', icon: 'save' })}`, 'sync-card')}
    ${card(html`<h2>${tp('Big repositories', '大倉庫')}</h2>
      <p class="help">${tp(`A Radicle computer takes at most ${humanSize(s.limit)} in one fetch. A bigger repository is marked "needs split": it will be split into part repositories with one master repository that lists them. Splitting is not built yet, so these wait.`, `一部 Radicle 電腦一次最多攞 ${humanSize(s.limit)}。再大嘅倉庫會標「要拆開」：之後會拆做幾個部分倉庫，加一個列出佢哋嘅主倉庫。拆開仲未整好，所以呢啲要等。`)}</p>
      <p class="help">${tp('Radicle has no release files; tags are kept. Release files can go into an encrypted storage disk of yours instead, at github-releases/<repository>/<tag>. The disk has to be unlocked while the sync runs.', 'Radicle 冇發佈檔案；標籤會保留。發佈檔案可以放入你嘅加密儲存磁碟，喺 github-releases/<倉庫>/<標籤>。同步嗰陣個磁碟要解鎖。')}</p>
      ${select(tp('Put release files in', '發佈檔案放入'), s.settings.releasesDisk ?? '', [['', tp('Nowhere (off)', '唔放（關）')], ...disks.map((d) => [d, d] as [string, string])], (v) => void set({ releasesDisk: v }), 'gh-sync-releases')}`, 'sync-card')}
    ${card(html`<h2>${tp('Safe from closing and crashes', '閂咗或者當機都唔怕')}</h2>
      <p class="help">${tp('Every step is written to disk before it starts. After a crash or a closed window the sync starts again at the step that did not finish, and checks what it had already sent instead of sending it again.', '每一步開始之前都寫落磁碟。當機或者閂咗窗之後，同步會喺未完成嗰步再開始，先檢查已經傳咗乜，唔會再傳多次。')}</p>
      <dl class="sync-facts"><dt>${tp('Queue', '隊伍')}</dt><dd>${tp(`${waiting} waiting, ${running} running`, `${waiting} 個等緊，${running} 個進行緊`)}</dd><dt>${tp('Last saved', '最後儲存')}</dt><dd>${date(s.queue.savedAt)}</dd></dl>`, 'sync-card')}
  </div>`;
}

/** The Advanced selection dialog: ordered rules, with a live count of what they pick. */
export function openRules(update: () => void): void {
  const s = syncState();
  const all = s?.repos ?? [];
  let draft: Rule[] = picks.get().rules.map((r) => ({ ...r }));
  let addKind: RuleKind = 'owner';
  const newRule = (kind: RuleKind): Rule => ({ id: String(Date.now()) + Math.random().toString(36).slice(2, 6), action: 'exclude', kind, value: kind === 'flag' ? 'fork' : kind === 'visibility' ? 'private' : kind === 'size' ? '500' : kind === 'pushed' ? '730' : kind === 'owner' ? all[0]?.owner ?? '' : '', cmp: kind === 'size' ? 'over' : kind === 'pushed' ? 'older' : undefined });
  const owners = [...new Set(all.map((r) => r.owner))].sort();
  const valueControl = (r: Rule, m: { redraw(): void }) => {
    const setV = (v: string) => { r.value = v; m.redraw(); };
    if (r.kind === 'owner') return select(tp('Account', '帳戶'), r.value, owners.map((o) => [o, o] as [string, string]), setV);
    if (r.kind === 'visibility') return select(tp('Visibility', '公開定私人'), r.value, [['public', tp('Public', '公開')], ['private', tp('Private', '私人')]], setV);
    if (r.kind === 'flag') return select(tp('Kind', '種類'), r.value, [['fork', tp('Fork', '分叉')], ['archived', tp('Archived', '已封存')], ['template', tp('Template', '範本')]], setV);
    if (r.kind === 'language') return select(tp('Language', '語言'), r.value, [...new Set(all.map((x) => x.language).filter(Boolean))].sort().map((l) => [l, l] as [string, string]), setV);
    if (r.kind === 'topic') return select(tp('Topic', '主題'), r.value, [...new Set(all.flatMap((x) => x.topics))].sort().map((l) => [l, l] as [string, string]), setV);
    const field = textField(r.kind === 'size' ? tp('MB', 'MB') : r.kind === 'pushed' ? tp('Days', '日') : tp('Name, or a pattern', '名，或者規則'), r.value, (v) => { r.value = v; m.redraw(); }, { type: r.kind === 'name' ? 'text' : 'number' });
    if (r.kind === 'size') return html`${select(tp('Compare', '比較'), r.cmp ?? 'over', [['over', tp('Over', '大過')], ['under', tp('Under', '細過')]], (v) => { r.cmp = v as Rule['cmp']; m.redraw(); })}${field}`;
    if (r.kind === 'pushed') return html`${select(tp('Compare', '比較'), r.cmp ?? 'older', [['older', tp('Not pushed for', '冇推送超過')], ['newer', tp('Pushed within', '最近推送')]], (v) => { r.cmp = v as Rule['cmp']; m.redraw(); })}${field}`;
    return html`${field}${toggle(tp('Regular expression', '規則表達式'), r.regex === true, (on) => { r.regex = on; m.redraw(); })}${r.regex && r.value && !pattern(r.value) ? html`<span class="regex-error" role="alert">${tp('That pattern does not work.', '呢個規則寫法唔得。')}</span>` : nothing}`;
  };
  openModal((m) => {
    const p = preview(draft, all);
    const move = (i: number, by: number) => { const j = i + by; if (j < 0 || j >= draft.length) return; [draft[i], draft[j]] = [draft[j], draft[i]]; m.redraw(); };
    return html`<div class="sheet-head"><h2>${tp('Advanced selection', '進階揀選')}</h2><button class="plain-btn sheet-close" aria-label=${tp('Close', '閂')} @click=${() => m.close()}>×</button></div>
      <p class="help">${tp('Rules run from top to bottom. The last rule that matches a repository decides whether it is synced; with no matching rule it is synced. Using these rules clears the ticks you made by hand.', '規則由上至下行。最後一條符合嘅規則決定同唔同步；冇規則符合就會同步。用呢啲規則會清走你自己剔嘅。')}</p>
      ${draft.length ? html`<ol class="sync-rules">${draft.map((r, i) => html`<li>
        ${select(tp('Do', '做'), r.action, [['include', tp('Include', '包括')], ['exclude', tp('Leave out', '唔包括')]], (v) => { r.action = v as Rule['action']; m.redraw(); })}
        <span class="sync-rule-kind">${kindName(r.kind)}</span>${valueControl(r, m)}
        <span class="sync-rule-text">${ruleText(r)}</span>
        ${iconBtn('arrow_upward', tp('Move up', '向上'), () => move(i, -1), i === 0)}${iconBtn('arrow_downward', tp('Move down', '向下'), () => move(i, 1), i === draft.length - 1)}
        ${iconBtn('delete', tp('Remove this rule', '刪呢條規則'), () => { draft = draft.filter((x) => x !== r); m.redraw(); })}</li>`)}</ol>` : html`<p>${tp('No rules yet: every repository is synced unless you untick it.', '未有規則：所有倉庫都會同步，除非你剔走。')}</p>`}
      <div class="row sync-add-rule">${select(tp('Add a rule for', '加規則：'), addKind, RULE_KINDS.map((k) => [k, kindName(k)] as [string, string]), (v) => { addKind = v as RuleKind; m.redraw(); })}
        ${btn(tp('Add rule', '加規則'), () => { draft = [...draft, newRule(addKind)]; m.redraw(); }, { icon: 'add', kind: 'tonal' })}</div>
      <p class="sync-preview" role="status">${tp(`These rules pick ${p.picked} of ${all.length} repositories: ${p.privateCount} private, ${p.publicCount} public. ${p.left} are left out.`, `呢啲規則喺 ${all.length} 個倉庫入面揀咗 ${p.picked} 個：${p.privateCount} 個私人，${p.publicCount} 個公開。${p.left} 個冇包括。`)}</p>
      <div class="row end">${btn(tp('Cancel', '取消'), () => m.close(), { kind: 'text' })}${btn(tp('Use these rules', '用呢啲規則'), () => { picks.set({ rules: draft, manual: {} }); m.close(); update(); }, { icon: 'check' })}</div>`;
  }, { label: tp('Advanced selection', '進階揀選'), className: 'sheet sync-rules-sheet' });
}

function repoRow(s: SyncState, r: GhRepo, on: boolean, flip: (r: GhRepo, on: boolean) => void): TemplateResult {
  return html`<li class="sync-repo" data-on=${on ? 'yes' : 'no'}>
    <input type="checkbox" aria-label=${tp(`Include ${r.fullName}`, `包括 ${r.fullName}`)} .checked=${on} @change=${(e: Event) => flip(r, (e.target as HTMLInputElement).checked)}>
    <div class="grow"><span class="sync-name"><strong data-user-text>${r.fullName}</strong>${r.private ? badge(tp('Private', '私人'), 'warn', 'lock') : nothing}${r.fork ? badge(tp('Fork', '分叉'), 'plain', 'call_split') : nothing}${r.archived ? badge(tp('Archived', '已封存'), 'plain', 'inventory_2') : nothing}${r.template ? badge(tp('Template', '範本')) : nothing}</span>
      ${r.description ? html`<span class="help" data-user-text>${r.description}</span>` : nothing}
      ${r.topics.length ? html`<span class="sync-topics" data-user-text>${r.topics.map((t) => html`<span>${t}</span>`)}</span>` : nothing}</div>
    <span class="sync-col" data-user-text>${r.language || '—'}</span><span class="sync-col num">${humanSize(r.bytes)}</span><span class="sync-col num" title=${tp('Stars', '星星')}>★ ${r.stars}</span>
    <span class="sync-col" title=${tp('Last push', '最後推送')}>${r.pushedAt ? formatTime(r.pushedAt, { date: true }) : '—'}</span><span class="sync-col state">${repoState(s, r, on)}</span></li>`;
}

export function githubSyncView(update: () => void): TemplateResult {
  const s = syncState();
  if (!firstAsk || (!s && !syncError())) { firstAsk = true; void refreshSync(); }
  const ready = checked() && canAct() && canGit();
  const why = !checked() ? '' : WHY_NO_BRIDGE;
  const header = (actions?: TemplateResult) => pageHeader(tp('Sync from GitHub', '由 GitHub 同步'), s?.accounts.length
    ? tp(`${s.accounts.map((a) => a.login).join(' and ')}: ${s.repos.length} repositories. Copied to Radicle on this host.`, `${s.accounts.map((a) => a.login).join(' 同 ')}：${s.repos.length} 個倉庫。複製去呢部主機嘅 Radicle。`)
    : tp('Copy your GitHub repositories to Radicle, with their history, branches and tags.', '將你嘅 GitHub 倉庫連歷史、分支同標籤複製去 Radicle。'), actions);
  if (!s) return html`${header()}${syncError() ? card(html`<p>${syncError()}</p>${why ? disabledWhy(why) : nothing}`) : html`<p class="help">${tp('Asking the host…', '問緊主機…')}</p>`}`;

  const { rules, manual } = picks.get();
  const now = Date.now();
  const isOn = (r: GhRepo) => chosen(rules, manual, r, now);
  const owners = [...new Set(s.repos.map((r) => r.owner))].sort();
  const base = s.repos.filter((r) => (!owner || r.owner === owner) && (show === 'all' || (show === 'will' ? isOn(r) : show === 'out' ? !isOn(r) : show === 'private' ? r.private : r.bytes > s.limit)));
  const found = filterBy(search, base, (r) => `${r.fullName} ${r.description} ${r.topics.join(' ')} ${r.language}`, update);
  const picked = s.repos.filter(isOn);
  const setManual = (next: typeof manual) => { picks.set({ rules, manual: next }); update(); };
  const flip = (r: GhRepo, on: boolean) => { const next = { ...manual }; if (on === byRules(rules, r, now)) delete next[r.id]; else next[r.id] = on; setManual(next); };
  const start = async () => {
    const ids = picked.filter((r) => !(s.synced[r.id] && !manual[r.id])).map((r) => r.id);
    const list = ids.length ? ids : picked.map((r) => r.id);
    const err = await change({ op: 'gh-sync-start', ids: list });
    if (err) toast(err, { tone: 'error' }); else toast(tp(`${list.length} repositories queued.`, `排咗 ${list.length} 個倉庫。`));
    update();
  };

  return html`${header(html`${btn(tp('Accounts', '帳戶'), () => { accountsOpen = !accountsOpen; update(); }, { kind: 'text', icon: 'manage_accounts' })}
      ${btn(tp('Advanced selection', '進階揀選'), () => openRules(update), { kind: 'outlined', icon: 'tune', disabled: !s.repos.length, why: tp('Add a GitHub account first.', '要先加 GitHub 帳戶。') })}
      ${btn(tp(`Sync ${picked.length} now`, `即刻同步 ${picked.length} 個`), () => void start(), { important: true, icon: 'sync', disabled: !ready || !picked.length || busy(s), why: !ready ? why : busy(s) ? tp('A sync is running. New repositories can be added once it ends, or press Pause.', '同步緊。完咗或者撳暫停之後先可以加。') : tp('Tick at least one repository.', '最少剔一個倉庫。') })}`)}
    ${noticeBar(s)}
    ${accountsOpen || !s.accounts.length ? accountsCard(s, update) : nothing}
    ${queueCard(s, update)}
    ${s.refreshError ? html`<p class="regex-error" role="alert">${s.refreshError}</p>` : nothing}
    ${s.accounts.length ? card(html`<div class="row sync-filters">${searchBox({ label: tp('Search names, descriptions and topics', '搜尋名、描述同主題'), state: search, onChange: update, id: 'gh-sync-search' })}
        ${select(tp('Organisation', '機構'), owner, [['', tp('All accounts and organisations', '所有帳戶同機構')], ...owners.map((o) => [o, o] as [string, string])], (v) => { owner = v; update(); }, 'gh-sync-owner')}
        ${select(tp('Show', '顯示'), show, [['all', tp('All', '全部')], ['will', tp('Will sync', '會同步')], ['out', tp('Left out', '冇包括')], ['private', tp('Private', '私人')], ['big', tp('Over 500 MB', '超過 500 MB')]], (v) => { show = v as typeof show; update(); })}
        ${btn(tp('Refresh the list', '重新攞清單'), async () => { const err = await change({ op: 'gh-sync-refresh' }); if (err) toast(err, { tone: 'error' }); update(); }, { kind: 'text', icon: 'refresh' })}</div>
      <div class="row sync-bulk" role="group" aria-label=${tp('Bulk selection', '一次過揀')}><span class="help">${tp('Bulk', '一次過')}</span>
        ${chip(tp('Select all', '全揀'), false, () => setManual(bulk.all(manual, found.items)))}${chip(tp('Select none', '全部唔揀'), false, () => setManual(bulk.none(manual, found.items)))}
        ${chip(tp('Invert', '反轉'), false, () => setManual(bulk.invert(manual, found.items, isOn)))}${chip(tp('Leave out forks', '唔包括分叉'), false, () => setManual(bulk.noForks(manual, s.repos)))}${chip(tp('Leave out archived', '唔包括已封存'), false, () => setManual(bulk.noArchived(manual, s.repos)))}
        ${rules.length ? chip(tp(`${rules.length} rules in use`, `用緊 ${rules.length} 條規則`), true, () => openRules(update)) : nothing}</div>
      <p role="status" class="help sync-count">${tp(`${picked.length} of ${s.repos.length} will sync. ${found.items.length} shown. List read ${date(s.refreshedAt)}.`, `${s.repos.length} 個入面 ${picked.length} 個會同步。顯示緊 ${found.items.length} 個。清單喺 ${date(s.refreshedAt)} 攞。`)}${found.pending ? ` ${tp('Searching…', '搵緊…')}` : ''}</p>
      ${found.items.length ? html`<ul class="sync-repos">${found.items.map((r) => repoRow(s, r, isOn(r), flip))}</ul>` : empty(s.repos.length ? tp('No repository matches.', '冇倉庫符合。') : tp('No repositories yet. Press Refresh the list.', '未有倉庫。撳重新攞清單。'), 'search')}`, 'sync-card') : nothing}
    ${settingsCards(s, update)}`;
}
