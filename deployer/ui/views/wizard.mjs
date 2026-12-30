// Options, plan review, progress and the two endings of a deployment.
import { shared } from '../shared.mjs';
import { html, nothing } from 'lit';
import { duration, submitted, routeStates } from '../format.mjs';
import { form, defaults } from '../form.mjs';
import { api, state, draw, go, tr, tx, icon, badge, button, facts, head, stepBar, screen, spacer, safely, copy, open, routeList, clock, titleOf, nameOf, focusHeading, visible, linked } from '../common.mjs';
import { curious } from '../../../ui/src/companion/ui.ts';
import { billTable } from '../bill.mjs';

const panels = import.meta.glob('../targets/*.mjs', { eager: true, import: 'default' });

export const jobOf = (id) => {
  if (!state.jobs.has(id)) state.jobs.set(id, { steps: new Map(), lines: [], end: null, cancelling: false, started: Date.now() });
  return state.jobs.get(id);
};

/* ---------- options ---------- */
export async function startWizard(id, preset) {
  const usual = { reach: state.settings.reach, imageSource: state.settings.imageSource };
  const wizard = { id, stage: 'options', values: preset ?? {}, fields: [], plan: null, preview: null, busy: false, jobId: null, error: null, touched: new Set(), show: false };
  state.wizard = wizard;
  wizard.fields = (await safely(() => api.fields(id, wizard.values))) ?? [];
  wizard.values = defaults(wizard.fields, { ...Object.fromEntries(Object.entries(usual).filter(([k]) => wizard.fields.some((f) => f.name === k))), ...wizard.values });
  go(`wizard/${id}`);
  draw();
  await refreshPreview();
}

const current = (w) => submitted(w.fields, w.values, w.touched, w.preview?.suggested ?? {}, visible);

let previewTurn = 0;
async function refreshPreview() {
  const w = state.wizard;
  const turn = ++previewTurn;
  try {
    const preview = await api.preview(w.id, current(w));
    if (turn !== previewTurn || state.wizard !== w) return;
    w.preview = preview;
    draw();
  } catch { /* the plan says why a value will not do */ }
}

let previewTimer;
export function setValue(name, value) {
  const w = state.wizard;
  w.values = { ...w.values, [name]: value };
  w.touched.add(name);
  w.error = null;
  draw();
  clearTimeout(previewTimer);
  previewTimer = setTimeout(refreshPreview, 150);
}

async function reviewPlan() {
  const w = state.wizard;
  w.busy = true;
  w.error = null;
  draw();
  const answer = await safely(() => api.plan(w.id, current(w)));
  w.busy = false;
  if (answer?.ok) Object.assign(w, { stage: 'review', plan: answer.plan, planId: answer.planId });
  else if (answer) w.error = answer.failure;
  draw();
  if (answer?.ok) focusHeading();
  else document.querySelector('.note.bad')?.scrollIntoView({ block: 'nearest' });
}

async function deploy() {
  const w = state.wizard;
  const started = await safely(() => api.deploy(w.planId));
  if (!started) return;
  w.jobId = started.jobId;
  w.stage = 'progress';
  jobOf(w.jobId);
  draw();
  focusHeading();
}

const panelOf = (id) => panels[`../targets/${id}.mjs`];

export function cancelJob(jobId) {
  jobOf(jobId).cancelling = true;
  api.cancel(jobId);
  draw();
}

// Some runs erase something first: the target says what stopping now would leave.
function askCancel(w, job) {
  const warning = panelOf(w.id)?.stopWarning?.(job);
  if (!warning) return cancelJob(w.jobId);
  state.stop = { ...warning, jobId: w.jobId };
  draw();
  document.querySelector('#stop-no')?.focus();
}

export async function retry(values) {
  const w = state.wizard;
  state.moment = null;
  await startWizard(w.id, { ...w.values, ...values });
}

/* ---------- shared bits ---------- */
const stops = (w) => w.preview?.stops ?? [];
const offline = () => (state.online ? nothing : html`<div class="note warn" role="status">${icon('cloud_off')}<span class="grow">${tr('offline')}</span></div>`);

export const failureFacts = (failure, planned = []) => {
  const at = planned.findIndex((s) => s.id === failure.step?.id);
  return facts([
    failure.step ? [tr('failedStep'), at >= 0 ? tr('stepOf', at + 1, planned.length, planned[at].title) : tx(failure.step.id)] : null,
    failure.code !== undefined && failure.code !== null ? [tr('exitCode'), failure.code] : null,
  ]);
};

const recoveryList = (failure, canRetry = true) => html`<ul class="recovery">${failure.recovery.map((r) => html`<li>${tx(r.text ?? r)}
  ${canRetry && r.values && state.wizard ? button(tr('tryAgain'), { kind: 'text', on: (e) => { e.stopPropagation(); retry(r.values); } }) : nothing}</li>`)}</ul>`;

export const leftFacts = (left) => (left?.length
  ? html`<section><h2>${tr('leftBehind')}</h2><ul>${left.map((l) => html`<li>${tx(l)}</li>`)}</ul></section>`
  : html`<p>${tr('nothingLeft')}</p>`);

export const failureDetail = (failure, left, planned, canRetry = true) => html`
  <section><h2>${tr('whatNow')}</h2>${recoveryList(failure, canRetry)}</section>
  <section><h2>${tr('whereStopped')}</h2>${failureFacts(failure, planned)}${failure.command ? html`<pre tabindex="0" aria-label=${tr('command')}>${failure.command}</pre>` : nothing}</section>
  ${failure.tail?.length ? html`<section><div class="row"><h2 class="grow">${tr('lastOutput')}</h2>${button(tr('copyOutput'), { kind: 'text', icon: 'content_copy', on: () => copy(failure.tail.join('\n')) })}</div><pre tabindex="0" aria-label=${tr('lastOutput')}>${failure.tail.join('\n')}</pre></section>` : nothing}
  ${leftFacts(left)}`;

function report(w, failure, planned) {
  const at = planned.find((s) => s.id === failure.step?.id);
  return [`${titleOf(w.id)}: ${tx(failure.message)}`, at ? `${tr('failedStep')}: ${tx(at.title)}` : '', failure.command ? `${tr('command')}: ${failure.command}` : '',
    failure.code !== undefined && failure.code !== null ? `${tr('exitCode')}: ${failure.code}` : '', failure.tail?.length ? `${tr('lastOutput')}:\n${failure.tail.join('\n')}` : ''].filter(Boolean).join('\n');
}

/* ---------- screens ---------- */
function options(w) {
  const browse = async (name, kind) => { const path = await safely(() => api.pick(kind)); if (path) setValue(name, path); };
  // A target's own panel goes above the generic fields when it asks to (top), otherwise below them.
  const panel = panels[`../targets/${w.id}.mjs`];
  const holder = panel ? html`<div id="panel"></div>` : nothing;
  return screen({
    top: html`${stepBar(1)}${head(titleOf(w.id), '')}`,
    body: html`${offline()}
      <form class="form" @submit=${(e) => { e.preventDefault(); reviewPlan(); }} @keydown=${(e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); reviewPlan(); } }}>
        ${panel?.top ? holder : nothing}
        ${form({ fields: w.fields, values: w.values, set: setValue, browse, suggested: w.preview?.suggested, touched: w.touched })}
        ${panel && !panel.top ? holder : nothing}
      </form>
      ${w.error ? html`<div class="note bad" role="alert">${icon('error')}<div class="grow"><strong>${tx(w.error.message)}</strong>${recoveryList(w.error)}${w.error.command ? html`<pre tabindex="0">${w.error.command}</pre>` : nothing}${w.error.tail?.length ? html`<pre tabindex="0">${w.error.tail.join('\n')}</pre>` : nothing}</div></div>` : nothing}
      ${w.busy ? html`<p role="status">${tr('planning')}</p><div class="progress busy" role="progressbar" aria-label=${tr('planning')}><i></i></div>` : nothing}`,
    side: stops(w).length ? routeList(stops(w), tr('willMake')) : nothing,
    foot: html`${button(tr('back'), { kind: 'text', icon: 'arrow_back', on: () => go('home') })}${spacer()}${button(tr('reviewPlan'), { kind: 'filled', off: w.busy && ['The plan is being checked now.', '而家檢查緊個計劃。'], on: reviewPlan })}`,
  });
}

function review(w) {
  const label = w.plan.deployLabel ? tx(w.plan.deployLabel) : tr('deploy');
  // Writing over a drive cannot be undone, so it takes the two keys and the slider first.
  const sure = async () => { if (await shared.superConfirm(w.plan.creates.map((c) => tx(c.name)).join(', '), 'erase', label)) deploy(); };
  const commands = w.plan.steps.flatMap((s) => s.commands ?? []);
  return screen({
    top: html`${stepBar(2)}${head(tr('checkPlan'), tr('nothingCreated'))}`,
    body: html`${w.plan.warnings.map((x) => html`<div class="note warn">${icon('warning')}<span class="grow">${tx(x)}</span></div>`)}
      <section><h2>${tr('whatHappens')}</h2><ol class="box plan">${w.plan.steps.map((s, i) => html`<li><span class="muted num">${i + 1}</span><strong>${tx(s.title)}</strong><span class="detail">${tx(s.detail)}</span></li>`)}</ol></section>
      ${w.plan.bill ? html`<section><h2>${tr('billCost')}</h2>${billTable(w.plan.bill)}</section>` : nothing}
      <section><h2>${tr('willCreate')}</h2>${facts(w.plan.creates.map((c) => [tx(c.kind), html`${tx(c.name)}${c.cost ? html` (${linked(tx(c.cost))})` : ''}`]))}</section>
      ${commands.length ? html`<section><div class="row"><h2 class="grow">${tr('commands')}</h2>
        <button type="button" class="btn text" role="switch" aria-checked=${w.show ? 'true' : 'false'} @click=${() => { w.show = !w.show; draw(); }}>${icon('code', 18)}<span>${tr(w.show ? 'hideCommands' : 'showCommands')}</span></button></div>
        <p class="muted">${tr('noShell')}</p>${w.show ? html`<pre tabindex="0" aria-label=${tr('commands')}>${commands.join('\n')}</pre>` : nothing}</section>` : nothing}
      <section><h2>${tr('changeMind')}</h2>${w.plan.changeMind ? html`<p>${tx(w.plan.changeMind)}</p>` : html`<p>${tr('cancelAnyTime')}</p><p class="muted">${tr('onlyOurs')}</p>`}</section>`,
    side: stops(w).length ? routeList(stops(w), tr('willMake')) : nothing,
    foot: html`${button(tr('back'), { kind: 'text', icon: 'arrow_back', on: () => { w.stage = 'options'; draw(); focusHeading(); } })}${spacer()}${button(label, { kind: w.plan.danger ? 'danger' : 'filled', icon: 'play_arrow', on: w.plan.danger ? sure : deploy })}`,
  });
}

const ICONS = { pending: 'radio_button_unchecked', running: 'progress_activity', done: 'check_circle', failed: 'error', skipped: 'remove_circle' };

export function stepRows(planned, job) {
  const ids = [...new Set([...planned.map((s) => s.id), ...job.steps.keys()])];
  return html`<ol class="box steps">${ids.map((id) => {
    const plan = planned.find((s) => s.id === id);
    const live = job.steps.get(id);
    const status = live?.state ?? 'pending';
    const took = live?.startedAt ? duration((live.endedAt ?? Date.now()) - live.startedAt, state.settings.language === 'zh-HK' ? 'zh-HK' : 'en') : '';
    return html`<li class=${status} data-m="step:${id}">${icon(ICONS[status])}<span class="grow"><strong>${tx(plan?.title ?? live?.detail ?? id)}</strong><span class="muted block">${tx(live?.detail ?? plan?.detail ?? '')}</span>
      ${status === 'running' && live?.progress !== undefined ? html`<span class="progress block" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(live.progress * 100)} aria-label=${tx(plan?.title ?? id)}><i style="width:${Math.round(live.progress * 100)}%"></i></span>` : nothing}</span>
      <span class="muted num">${took}</span><span class="muted word">${tr(status)}</span></li>`;
  })}</ol>`;
}

const COUNTED = { pending: 'waiting', running: 'running', done: 'done', failed: 'failed', skipped: 'skipped' };
/** What a file for the curious may hold: the plan's own step names and states, no addresses or output. */
export function jobSnapshot(planned, job) {
  const states = planned.map((s) => job.steps.get(s.id)?.state ?? 'pending');
  return { job: 'Deploying', state: 'running', started: job.started, done: states.filter((s) => s === 'done').length, total: planned.length, unit: 'steps',
    stages: planned.map((s, i) => ({ stage: typeof s.title === 'string' ? s.title : s.title?.en, state: COUNTED[states[i]] ?? 'waiting' })) };
}
function progress(w, job) {
  const planned = w.plan.steps;
  const running = planned.find((s) => job.steps.get(s.id)?.state === 'running');
  const done = planned.filter((s) => job.steps.get(s.id)?.state === 'done').length;
  const percent = Math.round((done / Math.max(1, planned.length)) * 100);
  return screen({
    top: html`${stepBar(3)}${head(tr('deploying', w.plan.data?.name ?? nameOf(w.id)), tr('keepsRunning'))}`,
    body: html`<section><div class="row"><h2 class="grow">${running ? tx(running.title) : tr('working')}</h2><span class="muted" data-n="done">${tr('stepsDone', done, planned.length)}</span></div>
        <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${percent} aria-label=${tr('progress')}><i style="transform:scaleX(${percent / 100})"></i></div>
        <div class="companion">${curious(() => jobSnapshot(planned, job), /^docker/.test(w.id))}</div></section>
      ${stepRows(planned, job)}
      <section><div class="row"><h2 class="grow">${tr('output')}</h2>${button(tr('copyOutput'), { kind: 'text', icon: 'content_copy', off: !job.lines.length && ['There is no output yet.', '仲未有輸出。'], on: () => copy(job.lines.join('\n')) })}</div>
        <pre class="log" tabindex="0" aria-label=${tr('output')}>${job.lines.join('\n')}</pre></section>`,
    side: routeList(routeStates(stops(w), job, null), tr('progress')),
    foot: html`<span class="muted">${tr('startedAt', clock(job.started))}</span>${spacer()}${button(tr(job.cancelling ? 'cancelling' : 'cancel'), { kind: 'outlined', off: job.cancelling && ['It is stopping now. What was made so far is listed when it ends.', '而家停緊。停咗會列出做咗啲乜。'], on: () => askCancel(w, job) })}`,
  });
}

export function reachedFrom(record, url) {
  if (record?.reach === 'local') return tr('reachLocal');
  if (record?.reach === 'lan') return tr('reachLan');
  return url ? tr('reachUnknown') : tr('reachTunnel');
}

export function resultFacts(result, checkedAt) {
  const record = result.record ?? {};
  const host = result.url ? new URL(result.url).hostname : '';
  return facts([
    checkedAt && result.url ? [tr('checked'), tr('checkedAnswered', clock(checkedAt))] : null,
    record.ports?.peer && host ? [tr('peers'), html`<code>${host}:${record.ports.peer}</code>`] : null,
    [tr('reachable'), reachedFrom(record, result.url)],
  ]);
}

export const linkBox = (url) => html`<div class="linkbox"><code class="grow">${url}</code>${button(tr('copyLink'), { kind: 'tonal', icon: 'content_copy', on: (e) => { e.stopPropagation(); copy(url); } })}</div>`;

export const sshBox = (ssh) => html`<section><h2>${tr('sshCommand')}</h2><pre tabindex="0">${ssh.command}</pre>${button(tr('copy'), { kind: 'text', icon: 'content_copy', on: (e) => { e.stopPropagation(); copy(ssh.command); } })}
  <p>${tr('thenOpen')} <code>${ssh.then}</code></p></section>`;

const withLink = (list, url) => list.map((s) => (s.pending && url ? { ...s, value: url, link: url } : s));

function success(w, job) {
  const took = (job.ended ?? Date.now()) - job.started;
  const result = job.end.result;
  const account = result.record?.account;
  const name = result.record?.name ?? nameOf(w.id);
  // A written drive or card is not running yet: the target's own panel says what to do next.
  const next = panelOf(w.id)?.after;
  const route = routeStates(stops(w), job, 'result').map((s) => (s.pending && !result.url ? { ...s, state: 'todo' } : s));
  return screen({
    top: stepBar(3),
    body: html`<div class="done-mark" aria-hidden="true">${icon('check', 30)}</div>
      <div><h1 tabindex="-1">${result.title ? tx(result.title) : tr('isRunning', name)}</h1><p class="muted">${next ? name : result.url ? tr('answeredHere') : tr('answeredThere')}</p></div>
      ${result.url ? linkBox(result.url) : nothing}
      ${result.ssh ? sshBox(result.ssh) : nothing}
      ${next ? html`<div class="after" data-record=${result.record.id}></div>` : account ? html`<div class="note info">${icon('how_to_reg')}<span class="grow">${tr('signInAs', account)}</span></div>`
    : html`<div class="note warn">${icon('person_add')}<span class="grow"><strong>${tr('createOwnerNow')}</strong> ${tr('firstOwns')}</span></div>`}
      ${!next && result.notes?.length ? html`<ul class="notes">${result.notes.map((n) => html`<li>${tx(n)}</li>`)}</ul>` : nothing}
      ${next ? nothing : resultFacts(result, job.ended)}`,
    side: routeList(withLink(route, result.url), tr('madeIn', { en: duration(took, 'en'), 'zh-HK': duration(took, 'zh-HK') })),
    foot: html`${button(tr('openInstances'), { kind: 'text', on: () => go('instances') })}${button(tr('deployAnother'), { kind: 'text', on: () => { state.wizard = null; go('home'); } })}${spacer()}
      ${result.url ? button(tr(account ? 'openSignIn' : 'openCreate'), { kind: 'filled', icon: 'open_in_new', on: () => open(result.url) }) : nothing}`,
  });
}

function failed(w, job) {
  const cancelled = job.end.type === 'cancelled';
  const failure = job.end.failure;
  const planned = w.plan.steps;
  const made = state.instances.find((i) => i.name === w.plan.data?.name && i.status !== 'ready');
  const fix = failure?.recovery.find((r) => r.values);
  const ended = cancelled ? 'cancelled' : 'failure';
  return screen({
    top: html`${stepBar(3)}${head(tr(cancelled ? 'cancelledTitle' : 'failedTitle'), cancelled ? '' : tx(failure.message))}`,
    body: cancelled ? html`${leftFacts(job.end.left)}${stepRows(planned, job)}` : failureDetail(failure, job.end.left, planned),
    side: routeList(routeStates(stops(w), job, ended), tr('howFar'), made ? button(tr('removeMade'), { kind: 'outlined', on: () => go(`remove/${made.id}`) }) : nothing),
    foot: html`${cancelled ? nothing : button(tr('copyReport'), { kind: 'text', icon: 'content_copy', on: () => copy(report(w, failure, planned)) })}
      ${button(tr('openInstances'), { kind: 'text', on: () => go('instances') })}${spacer()}
      ${button(tr('tryAgain'), { kind: fix ? 'outlined' : 'filled', on: () => retry({}) })}
      ${fix ? button(tx(fix.text), { kind: 'filled', on: () => retry(fix.values) }) : nothing}`,
  });
}

export function wizardScreen() {
  const w = state.wizard;
  if (w.stage === 'options') return options(w);
  if (w.stage === 'review') return review(w);
  const job = jobOf(w.jobId);
  if (!job.end) return progress(w, job);
  return job.end.type === 'result' ? success(w, job) : failed(w, job);
}
