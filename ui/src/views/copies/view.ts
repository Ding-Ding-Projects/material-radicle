// What people see of the copies store: the progress bar, the repository panel, the switch-off
// answer and the questions.
import { curious } from '../../curious';
import { nothing, TemplateResult } from 'lit';
import { choose, copies, CopyNode, CopyRepo, doneCount, Picture, refreshCopies, remoteHost, repoCopies, safe, statusOf, switchOff, waitedFor, Blocker } from '../../copies';
import { canAct, runBridge } from '../../bridge';
import { t, tf, tp } from '../../i18n';
import { QUESTION_WORDS } from '../../i18n-copies';
import { btn, icon, select } from '../../c';
import { handoverPanel } from './handover';
import { formatTime, sound, toast, superConfirm } from '../../ui';
import { jobs } from '../../jobs';
import { card } from '../parts';
import { act, ridPath } from '../repo/common';
import { newSearch, searchBox, matcher } from '../search';
import { html, say } from '../../words';
import { redraw } from '../../load';

const NOTICE = 'https://radicle.dev/faq';
const clock = (ms: number) => formatTime(ms, { date: false, seconds: true, zone: false });
const duration = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const size = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`);
const ICONS = { waiting: 'schedule', eating: 'restaurant', done: 'check_circle', stalled: 'cloud_off', old: 'history', refused: 'block' } as const;

export const liveMark = (p: Picture) => (p.node === 'running'
  ? html`<span class="live-mark"><i aria-hidden="true"></i>${tf('copies.live', { time: clock(p.checkedAt) })}</span>`
  : html`<span class="live-mark old">${icon('cloud_off')}${p.checkedAt ? tf('copies.old.answer', { time: clock(p.checkedAt) }) : t('copies.unavailable')}</span>`);

const barText = (done: number, total: number) => tf('copies.aria.text', { done, total });

/** One segment per node waited for. It fills only when that node is confirmed. */
export function eatBar(repo: CopyRepo, small = false): TemplateResult | typeof nothing {
  const nodes = waitedFor(repo);
  if (!nodes.length) return nothing;
  const done = doneCount(repo);
  return html`<div class="eat ${small ? 'sm' : ''}" role="progressbar" aria-label=${tf('copies.aria.label', { repo: repo.name })} aria-valuemin="0" aria-valuemax=${nodes.length} aria-valuenow=${done}
    aria-valuetext=${`${barText(done, nodes.length)}. ${nodes.filter((n) => n.state !== 'done').map((n) => `${n.name}: ${t(`copies.node.${n.state}`)}`).join(', ')}`} data-full=${done === nodes.length ? 'yes' : 'no'}>
    ${nodes.map((n) => html`<span class="es" data-s=${n.state}><span class="nm" data-user-text>${n.name}</span><i class="cr"></i><span class="mo">${icon(ICONS[n.state])}</span></span>`)}</div>`;
}

export function statusText(r: CopyRepo): string {
  const s = statusOf(r);
  const done = doneCount(r);
  const text = s === 'on' ? (done === 1 ? t('copies.state.on.one') : tf('copies.state.on', { done }))
    : s === 'copying' ? tf('copies.state.copying', { done, total: waitedFor(r).length })
      : t(`copies.state.${s}`);
  return r.private ? `${t('copies.state.private')}. ${text}` : text;
}

function retryLine(p: Picture, n: CopyNode): string {
  const r = n.retry!;
  if (r.stopped) return t('copies.retry.stopped');
  if (!p.auto) return t('copies.retry.off');
  if (r.running) return tf('copies.retry.now', { n: r.try });
  return r.at && r.at > Date.now() ? tf('copies.retry.in', { wait: duration(r.at - Date.now()), n: r.try }) : tf('copies.retry.soon', { n: r.try });
}

function nodeRow(p: Picture, repo: CopyRepo, n: CopyNode): TemplateResult {
  const detail = n.state === 'done' ? (n.confirmedAt ? tf('copies.detail.done', { time: clock(n.confirmedAt) }) : '')
    : n.state === 'eating' && n.sent ? tf('copies.detail.sent', { size: size(n.sent) })
      : n.state === 'old' && n.version ? tf('copies.detail.old', { version: n.version }) : t(`copies.detail.${n.state}`);
  const failing = n.state === 'stalled' || n.state === 'old' || n.state === 'waiting';
  return html`<li class="copy-node" data-s=${n.state}>
    <span class="copy-mark" aria-hidden="true">${icon(ICONS[n.state])}</span>
    <div class="grow"><strong data-user-text>${n.name}</strong> <span class="copy-word">${t(`copies.node.${n.state}`)}</span>
      <span class="help">${detail}${n.version && n.state === 'done' ? html` · ${tf('copies.version', { version: n.version })}` : nothing}</span>
      <span class="help">${n.online ? t('copies.online') : html`${t('copies.offline')}${n.lastSeen ? html` · ${tf('copies.seen', { time: formatTime(n.lastSeen) })}` : nothing}`}</span>
      ${failing && n.retry && p.node === 'running' ? html`<span class="help">${retryLine(p, n)}</span>` : nothing}</div>
    ${failing && n.retry && p.node === 'running' ? html`<div class="row">
      ${btn(t('copies.try'), () => choose({ op: 'copies-retry', rid: repo.rid, nid: n.nid }), { kind: 'text', icon: 'refresh', title: tf('copies.try.aria', { name: n.name }) })}
      ${n.retry.stopped ? nothing : btn(t('copies.stop'), () => choose({ op: 'copies-stop', rid: repo.rid, nid: n.nid, stopped: true }), { kind: 'text', title: tf('copies.stop.aria', { name: n.name }) })}</div>` : nothing}
  </li>`;
}

interface ShareStep { label: string; ok: boolean; detail: string }
interface Shared { visibility?: 'private' | 'public'; steps: ShareStep[]; nodes: { node: string; alias: string; inSync: boolean }[]; copies: number; safe: boolean }
/** Keep trying: the host connects to more servers and announces again, with pauses, until enough copies. */
interface Eat { state: 'running' | 'done' | 'short' | 'stopped' | 'failed'; round: number; rounds: number; copies: number; want: number; note: string; nodes: { nid: string; inSync: boolean }[] }
const eating = new Map<string, Eat>();
let wanted = 1;
async function keepTrying(rid: string): Promise<void> {
  const start = await runBridge({ op: 'seeds-eat', rid, want: wanted } as never);
  if (!start.ok) { toast(start.error ?? say('That did not work.'), { tone: 'error' }); return; }
  const poll = async () => {
    const r = await runBridge({ op: 'seeds-eat-status', rid } as never);
    let e: Eat | null = null;
    try { e = JSON.parse(r.output) as Eat | null; } catch { /* nothing yet */ }
    if (e) eating.set(rid, e);
    redrawCopies();
    if (e?.state === 'running') setTimeout(() => void poll(), 5000);
    else if (e?.state === 'done') { toast(say('Done. Enough other computers hold the newest version, so this one can be switched off.')); sound('success'); void refreshCopies(); }
  };
  await poll();
}
function eatPanel(rid: string): TemplateResult | typeof nothing {
  const e = eating.get(rid);
  if (!e) return html`<div class="row">${select(say('Copies wanted'), String(wanted), [1, 2, 3, 5].map((n) => [String(n), String(n)] as [string, string]), (v) => { wanted = Number(v); redrawCopies(); })}
    ${btn(say('Keep trying until they have it'), () => void keepTrying(rid), { kind: 'tonal', icon: 'autorenew' })}</div>`;
  const pct = e.state === 'running' ? Math.round((e.round / Math.max(1, e.rounds)) * 100) : 100;
  return html`<div class="steps-run"><div class=${`steps-bar${e.state === 'running' ? ' moving' : ''}`} role="progressbar" aria-valuenow=${pct} aria-valuemin="0" aria-valuemax="100" aria-label=${say('Trying')}><i style=${`width:${pct}%`}></i></div>
    <p class="steps-status">${say(`${e.copies} of ${e.want} copies`)}${e.state === 'running' ? say(`, try ${e.round} of ${e.rounds}`) : ''}. ${e.note}</p>
    ${e.state === 'running' ? curious(() => ({ job: 'Waiting for copies', state: 'running', done: e.copies, total: e.want, unit: 'copies', stages: [{ stage: 'Asking other computers', state: 'running', done: e.round, total: e.rounds, unit: 'tries' }] })) : nothing}
    ${e.state === 'running' ? btn(say('Stop trying'), async () => { await runBridge({ op: 'seeds-eat-stop', rid } as never); eating.delete(rid); redrawCopies(); }, { kind: 'text', icon: 'stop' }) : btn(say('Try again'), () => { eating.delete(rid); void keepTrying(rid); }, { kind: 'text', icon: 'refresh' })}</div>`;
}

/** The last Upload for each repository, shown on its panel until the page is left. */
const shared = new Map<string, { busy: boolean; result?: Shared; error?: string; at: number }>();
let redrawCopies: () => void = () => redraw();

/**
 * Upload: starts the node if needed, seeds the repository here, connects to the public seeds
 * when there is no peer, announces it, then reads which nodes hold the newest version.
 */
async function syncNow(rid: string): Promise<void> {
  if (shared.get(rid)?.busy) return;
  shared.set(rid, { busy: true, at: Date.now() });
  redrawCopies();
  const r = await runBridge({ op: 'share-out', rid } as never);
  let result: Shared | undefined;
  try { const parsed = JSON.parse(r.output); if (Array.isArray(parsed?.steps)) result = parsed as Shared; } catch { /* no picture */ }
  shared.set(rid, { busy: false, result, error: r.ok && result ? undefined : r.error || r.output || t('copies.unavailable'), at: Date.now() });
  if (r.ok && result?.safe) { toast(t('copies.safe.one')); sound('success'); }
  void refreshCopies();
  redrawCopies();
}

function sharePanel(rid: string): TemplateResult | typeof nothing {
  const s = shared.get(rid);
  if (!s) return nothing;
  if (s.busy) return html`<div class="steps-run"><div class="steps-bar moving" role="progressbar" aria-label=${say('Sending it to the network')}><i style="width:10%"></i></div><p class="steps-status">${say('Sending it: starting Radicle, connecting to the network and telling it about the repository…')}</p>${curious(() => ({ job: 'Sending to the network', state: 'running', stages: [{ stage: 'Starting, connecting and telling the network', state: 'running' }] }))}</div>`;
  const res = s.result;
  const restricted = res?.visibility === 'private' || (!res?.visibility && repoCopies(rid)?.private);

  return html`<div class="steps-run">${res ? html`<ol class="steps-list">${res.steps.map((x) => html`<li class=${x.ok ? 's-done' : 's-warn'}>${icon(x.ok ? 'check_circle' : 'warning')}<span><strong>${say(x.label)}</strong>${x.detail ? html`<small>${x.detail}</small>` : nothing}</span></li>`)}</ol>
    <p class="steps-status">${res.safe ? say(`${res.copies} other computer${res.copies === 1 ? '' : 's'} on the network ${res.copies === 1 ? 'has' : 'have'} the newest version. Check Home before switching off.`) : restricted ? t('copies.private.next') : t('copies.public.next')}</p>` : nothing}
    ${s.error ? html`<p class="error">${s.error}</p>` : nothing}
    ${res && !res.safe && !restricted ? eatPanel(rid) : nothing}
    ${res && !restricted ? handoverPanel(rid, redrawCopies) : nothing}</div>`;
}
const questionsLink = () => btn(t('qa.link'), () => { location.hash = '#/help/copies'; }, { kind: 'text', icon: 'contact_support' });

function privateNote(): TemplateResult {
  return html`<p class="copy-warn">${icon('gpp_maybe')}<span>${t('copies.private.warn')} <a href=${NOTICE} target="_blank" rel="noreferrer">${t('copies.private.read')}</a></span></p>`;
}

/** The fetch this host is doing itself. Radicle gives no counts, so it moves without a number. */
export function downloads(p: Picture): TemplateResult[] {
  return p.jobs.filter((j) => j.rid && ['clone', 'sync', 'seed', 'git-checkout-rid'].includes(j.op)).map((j) => {
    const name = p.repos.find((r) => r.rid === j.rid)?.name ?? j.rid!.slice(4, 14);
    return html`<div class="copy-download"><p><strong>${tf('copies.download', { repo: name })}</strong> <span class="help">${duration(Date.now() - j.since)}</span></p>
      <div class="eat" role="progressbar" aria-label=${tf('copies.download', { repo: name })} aria-valuetext=${t('copies.download.note')}><span class="es" data-s="eating"><i class="cr"></i></span></div><p class="help">${t('copies.download.note')}</p></div>`;
  });
}

/** The panel on a repository's page. */
export function copyPanel(rid: string, update?: () => void): TemplateResult | typeof nothing {
  if (update) redrawCopies = update;
  if (!canAct()) return card(html`<h2 class="md-typescale-title-large">${t('copies.title')}</h2><p>${t('copies.state.unknown')}. ${t('copies.unavailable')}</p>`, 'copy-card');
  const p = copies();
  const r = repoCopies(rid);
  if (!p || !r) return card(html`<h2 class="md-typescale-title-large">${t('copies.title')}</h2><p aria-live="polite">${t('copies.state.unknown')}. ${p ? liveMark(p) : nothing}</p>`, 'copy-card');
  const done = doneCount(r);
  const total = waitedFor(r).length;
  const fresh = statusOf(r) === 'copying' && r.since;
  return card(html`<div class="copy-head"><h2 class="md-typescale-title-large">${t('copies.title')}</h2>${liveMark(p)}</div>
    <p class="copy-state" aria-live="polite">${statusText(r)}</p>
    <p class="help">${t('copies.explain')}</p>
    ${total ? html`<p>${done === total ? (done === 1 ? t('copies.safe.one') : tf('copies.safe', { done })) : tf('copies.count', { done, total })}${fresh ? html` · ${tf('copies.elapsed', { time: duration(Date.now() - r.since!) })}` : nothing}</p>` : html`<p>${t(r.private ? 'copies.private.next' : 'copies.alone')}</p>`}
    ${r.nodes.filter((n) => n.state === 'eating').map((n) => html`<p data-user-text>${tf('copies.now', { node: n.name, repo: r.name })}</p>`)}
    ${eatBar(r)}
    ${fresh && r.version && r.nodes.some((n) => n.version && n.version !== r.version) ? html`<p class="help">${tf('copies.still', { version: r.nodes.find((n) => n.version && n.version !== r.version)!.version! })}</p>` : nothing}
    ${r.nodes.length ? html`<ul class="copy-nodes">${r.nodes.map((n) => nodeRow(p, r, n))}</ul>` : nothing}
    ${r.private ? privateNote() : nothing}
    ${r.private && r.mine && r.known ? html`<details><summary>${tp('Publish the original without encryption', '公開原本未加密嘅內容')}</summary>
      <p>${tp('Anyone could copy the files and their history permanently. For an encrypted copy, use Encrypted storage instead.', '任何人都可以永久複製檔案同紀錄。如需加密副本，請用加密儲存。')}</p>
      ${btn(tp('Make public', '公開'), async () => {
        if (await superConfirm(say('this repository public on the Radicle network'), r.name, tp('Make public', '公開'))) {
          if (await act({ op: 'publish', rid }, tp('Publication requested. Checking visibility…', '已要求公開，檢查緊可見度…'))) await refreshCopies();
        }
      }, { kind: 'outlined' })}</details>` : nothing}
    ${sharePanel(rid)}
    <div class="row">${btn(say('Upload'), () => void syncNow(rid), { kind: 'tonal', icon: 'cloud_upload', disabled: Boolean(shared.get(rid)?.busy) })}${total || r.private ? nothing : btn(t('copies.addSeed'), () => { location.hash = '#/nodes'; }, { kind: 'text', icon: 'add' })}${questionsLink()}</div>`, 'copy-card');
}

/** A short line with the small bar, for the repository list and the repository header. */
export function copyStrip(rid: string): TemplateResult | typeof nothing {
  if (!canAct()) return nothing;
  const p = copies();
  const r = repoCopies(rid);
  if (!p || !r) return nothing;
  return html`<div class="copy-strip">${eatBar(r, true)}<a href=${ridPath(rid, 'network')}>${icon(p.node !== 'running' ? 'help' : statusOf(r) === 'copying' ? 'restaurant' : safe(r) ? 'check_circle' : 'content_copy')}<span>${p.node === 'running' ? statusText(r) : t('copies.state.unknown')}</span></a></div>`;
}

function overall(p: Picture): TemplateResult | typeof nothing {
  const owned = p.repos.filter((r) => r.mine && !r.leftOut);
  const repos = owned.filter((r) => waitedFor(r).length);
  if (!repos.length) return nothing;
  const total = repos.reduce((n, r) => n + waitedFor(r).length, 0);
  const done = repos.reduce((n, r) => n + doneCount(r), 0);
  return html`<div class="copy-all"><p><strong>${tf('copies.all.count', { done, total })}</strong> · ${tf('copies.all.safe', { done: repos.filter((r) => doneCount(r) === waitedFor(r).length).length, total: owned.length })}</p>
    <div class="eat-groups" role="progressbar" aria-label=${t('copies.all.title')} aria-valuemin="0" aria-valuemax=${total} aria-valuenow=${done} aria-valuetext=${tf('copies.all.aria', { done, total })}>
      ${repos.map((r) => html`<div class="eat-group" style="flex:${waitedFor(r).length}"><div class="eat sm" aria-hidden="true">${waitedFor(r).map((n) => html`<span class="es" data-s=${n.state}><i class="cr"></i></span>`)}</div><a href=${ridPath(r.rid, 'network')} data-user-text>${r.name}</a></div>`)}</div></div>`;
}

const jobName = (op: string) => `rad ${op.replace(/^git-/, 'git ')}`;

function blockerRow(b: Blocker): TemplateResult {
  if (b.kind === 'job') return html`<li><span class="grow">${tf('safe.block.job', { job: jobName(b.job!.op) })}</span>${btn(t('safe.openJob'), () => { location.hash = '#/activity'; }, { kind: 'text' })}</li>`;
  const r = b.repo!;
  if (b.kind === 'unpushed') return html`<li><span class="grow">${tf('safe.block.unpushed', { repo: r.name, copies: list(r.unpushed!) })}</span>
    ${btn(t('safe.openCopy'), () => { location.hash = `#/git/${encodeURIComponent(r.unpushed![0])}/changes`; }, { kind: 'text' })}</li>`;
  const text = b.kind === 'copying' ? tf('safe.block.copying', { repo: r.name, done: doneCount(r), total: waitedFor(r).length })
    : b.kind === 'offline' ? tf('safe.block.offline', { repo: r.name, done: doneCount(r) }) : tf(`safe.block.${b.kind}`, { repo: r.name });
  return html`<li><span class="grow">${text}</span>
    ${btn(t('copies.sync'), () => syncNow(r.rid), { kind: 'text', icon: 'sync', disabled: Boolean(shared.get(r.rid)?.busy), title: `${t('copies.sync')}: ${r.name}` })}
    ${btn(t('safe.open'), () => { location.hash = ridPath(r.rid, 'network'); }, { kind: 'text' })}
    ${r.private ? btn(t('safe.leaveOut'), () => choose({ op: 'copies-leave-out', rid: r.rid, out: true }), { kind: 'text' }) : nothing}</li>`;
}

export function answerWords(p: Picture): { title: string; text: string; tone: 'ok' | 'wait' | 'unknown' } {
  const s = switchOff(p);
  if (s.answer === 'unknown') return { title: t('safe.unknown'), text: t('safe.unknown.text'), tone: 'unknown' };
  const all = s.owned.every((r) => r.nodes.every((n) => n.state === 'done' || n.state === 'refused'));
  if (s.answer === 'yes') return { title: s.owned.length ? t(all ? 'safe.yes' : 'safe.yes.some') : t('safe.short.yes'), text: s.owned.length ? tf('safe.yes.text', { n: s.owned.length }) : t('safe.none'), tone: 'ok' };
  return { title: s.blockers.length === 1 ? t('safe.no.one') : tf('safe.no', { n: s.blockers.length }), text: '', tone: 'wait' };
}

/** The one answer on Home. */
export function safePanel(): TemplateResult | typeof nothing {
  if (!canAct()) return nothing;
  const p = copies();
  if (!p) return nothing;
  const s = switchOff(p);
  const a = answerWords(p);
  const remote = remoteHost();
  return card(html`<div class="copy-head"><h2 class="md-typescale-title-large">${t('safe.title')}</h2>${liveMark(p)}</div>
    ${remote ? html`<p class="safe-title">${t('safe.remote')}</p>` : nothing}
    <div class="safe-answer" data-tone=${a.tone} aria-live="polite"><span aria-hidden="true">${icon(a.tone === 'ok' ? 'check_circle' : a.tone === 'wait' ? 'hourglass_top' : 'help')}</span>
      <div><p class="safe-title">${a.title}</p>${a.text ? html`<p>${a.text}</p>` : nothing}</div></div>
    <p class="help">${t('copies.explain')}</p>
    ${s.blockers.length ? html`<ul class="safe-blockers">${s.blockers.map(blockerRow)}</ul>` : nothing}
    ${s.blockers.some(b => b.repo?.private) ? privateNote() : nothing}
    ${s.blockers.map(b => b.repo && shared.has(b.repo.rid) ? sharePanel(b.repo.rid) : nothing)}
    ${overall(p)}
    ${downloads(p)}
    ${s.leftOut.length ? html`<p class="help">${tf('safe.leftOut', { repos: s.leftOut.map((r) => r.name).join(', ') })} ${s.leftOut.map((r) => btn(`${t('safe.countAgain')}: ${r.name}`, () => choose({ op: 'copies-leave-out', rid: r.rid, out: false }), { kind: 'text' }))}</p>` : nothing}
    <p class="help">${t('safe.off')} ${t('safe.promise')} ${t('safe.never')}</p>
    <div class="row">${questionsLink()}</div>`, 'copy-card safe-card');
}

/** The short form for a host's card: "Switch off? Not yet". */
export function safeFact(): string {
  if (!canAct()) return '';
  const p = copies();
  if (!p) return '';
  const answer = switchOff(p).answer;
  return answer === 'yes' ? t('safe.short.yes') : answer === 'no' ? t('safe.short.no') : t('safe.unknown');
}

// ---------------------------------------------------------------- questions

interface Question { id: string; answer: (p: Picture) => string; action?: (p: Picture) => TemplateResult | typeof nothing }
const list = (names: string[]) => names.join(', ');
const mine = (p: Picture) => p.repos.filter((r) => r.mine);
const firstBlocker = (p: Picture) => switchOff(p).blockers.find((b) => b.repo && b.kind !== 'unpushed');
const syncFirst = (p: Picture) => { const b = firstBlocker(p); return b ? btn(`${t('copies.sync')}: ${b.repo!.name}`, () => syncNow(b.repo!.rid), { kind: 'tonal', icon: 'sync' }) : nothing; };

/** Every node holding the newest version of something of yours, with what it holds. */
function holders(p: Picture): { name: string; online: boolean; repos: CopyRepo[] }[] {
  const by = new Map<string, { name: string; online: boolean; repos: CopyRepo[] }>();
  for (const r of mine(p)) for (const n of r.nodes) {
    if (n.state !== 'done') continue;
    const h = by.get(n.nid) ?? { name: n.name, online: n.online, repos: [] };
    h.repos.push(r);
    by.set(n.nid, h);
  }
  return [...by.values()];
}

export const QUESTIONS: Question[] = [
  {
    id: 'off',
    answer: (p) => { const s = switchOff(p); const a = answerWords(p); const first = s.blockers.find((b) => b.repo); return [a.title, a.text, first ? tf(`safe.block.${first.kind}`, { repo: first.repo!.name, done: doneCount(first.repo!), total: waitedFor(first.repo!).length, copies: list(first.repo!.unpushed ?? []) }) : ''].filter(Boolean).map((x) => (/[.。]$/.test(x) ? x : x + t('copies.stop.mark'))).join(' '); },
    action: syncFirst,
  },
  {
    id: 'who',
    answer: (p) => (holders(p).length ? holders(p).map((h) => tf('qa.a.who.node', { node: h.name, repos: list(h.repos.map((r) => r.name)), online: h.online ? t('copies.online') : t('copies.offline') })).join('\n') : t('qa.a.who.none')),
  },
  {
    id: 'issues',
    answer: (p) => (mine(p).length ? mine(p).map((r) => tf('qa.a.issues', { repo: r.name, count: issueCount(r.rid), where: statusText(r) })).join('\n') : t('qa.a.none.repos')),
    action: syncFirst,
  },
  {
    id: 'push',
    answer: (p) => {
      if (!mine(p).length) return t('qa.a.none.repos');
      const yes = mine(p).filter(safe).map((r) => r.name);
      const no = mine(p).filter((r) => !safe(r)).map((r) => r.name);
      return [yes.length ? tf('qa.a.push.yes', { repos: list(yes) }) : '', no.length ? tf('qa.a.push.no', { repos: list(no) }) : ''].filter(Boolean).join(' ');
    },
    action: syncFirst,
  },
  {
    id: 'private',
    answer: (p) => { const priv = p.repos.filter((r) => r.private); return priv.length ? priv.map((r) => tf('qa.a.private', { repo: r.name, state: statusText(r) })).join('\n') : t('qa.a.private.none'); },
    action: () => html`<a href=${NOTICE} target="_blank" rel="noreferrer">${t('copies.private.read')}</a>`,
  },
  {
    id: 'long',
    answer: (p) => {
      const seen = mine(p).flatMap((r) => r.nodes.filter((n) => n.state === 'done' && n.confirmedAt).map((n) => tf('qa.a.long.seen', { node: n.name, repo: r.name, time: formatTime(n.confirmedAt!) })));
      return tf('qa.a.long', { seen: seen.slice(0, 4).join(' ') });
    },
  },
  {
    id: 'stay',
    answer: (p) => tf('qa.a.stay', { n: holders(p).length }),
  },
  {
    id: 'all',
    answer: (p) => { const h = holders(p); return tf('qa.a.all', { online: h.filter((x) => x.online).length, total: h.length }); },
  },
  {
    id: 'new',
    answer: (p) => { const missing = mine(p).filter((r) => !doneCount(r)).map((r) => r.name); return missing.length ? tf('qa.a.new.no', { repos: list(missing) }) : mine(p).length ? tf('qa.a.new.yes', { n: mine(p).length }) : t('qa.a.none.repos'); },
  },
];

// Issue and patch counts come from the node's API, asked once a minute per repository.
const counts = new Map<string, { at: number; text: string }>();
function issueCount(rid: string): string {
  const c = counts.get(rid);
  if (!c || Date.now() - c.at > 60_000) {
    counts.set(rid, { at: Date.now(), text: c?.text ?? t('copies.state.unknown') });
    void import('../../api').then(({ api }) => api.repo(rid)).then((r) => counts.set(rid, { at: Date.now(), text: tf('qa.a.issues.count', { issues: r.issues.open, patches: r.patches.open }) })).catch(() => {});
  }
  return counts.get(rid)!.text;
}

const STOP = new Set(['the', 'does', 'what', 'who', 'how', 'can', 'are', 'and', 'for', 'have', 'get', 'will', 'when', 'you', 'they', 'with', 'this']);
const search = newSearch();

/** The questions a typed question matches: the app's search first, then shared words. */
export function matching(): Question[] {
  const m = matcher(search);
  const hit = QUESTIONS.filter((q) => m.test(`${t(`qa.q.${q.id}`)} ${t(`qa.e.${q.id}`)} ${QUESTION_WORDS[q.id]}`));
  if (hit.length || search.regex) return hit;
  const asked = search.text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !STOP.has(w));
  const score = (q: Question) => { const words = `${t(`qa.q.${q.id}`)} ${QUESTION_WORDS[q.id]}`.toLowerCase().split(/[^\p{L}\p{N}]+/u); return asked.filter((w) => words.includes(w)).length; };
  return QUESTIONS.filter((q) => score(q) > 0).sort((a, b) => score(b) - score(a));
}

/** A question's answer, never passing an old or partly read picture off as current. */
export function answerOf(q: Question, p: Picture): string {
  const text = q.answer(p);
  if (q.id === 'off') return text;
  if (p.node !== 'running') return tf('qa.old', { time: clock(p.checkedAt), text });
  const unread = p.repos.filter((r) => !r.known);
  return unread.length ? `${tf('qa.unread', { repos: list(unread.map((r) => r.name)) })} ${text}` : text;
}

export function questions(update: () => void): TemplateResult {
  const p = canAct() ? copies() : null;
  const found = matching();
  return card(html`<div class="copy-head"><h2 class="md-typescale-title-large" id="copy-questions">${t('qa.title')}</h2>${p ? liveMark(p) : nothing}</div>
    <p class="help">${t('copies.explain')}</p>
    ${searchBox(t('qa.search'), search, update)}
    ${found.length ? found.map((q, i) => html`<details class="qa" ?open=${i === 0 && !!search.text}><summary>${t(`qa.q.${q.id}`)}</summary>
      <p class="qa-answer" aria-live="polite">${p ? answerOf(q, p) : t('copies.unavailable')}</p>
      ${p && q.action ? html`<div class="row">${q.action(p)}</div>` : nothing}
      <p class="help">${t(`qa.e.${q.id}`)}</p></details>`) : html`<p>${t('qa.none')}</p>`}`, 'copy-card');
}
