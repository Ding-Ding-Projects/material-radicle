// The page. It only talks to the main process through window.deployer.
import { html, render, nothing } from 'lit';
import '@fontsource-variable/roboto-flex';
import '@fontsource-variable/roboto-mono';
import 'material-symbols/rounded.css';
import '@material/web/button/filled-button.js';
import '@material/web/button/filled-tonal-button.js';
import '@material/web/button/outlined-button.js';
import '@material/web/button/text-button.js';
import '@material/web/checkbox/checkbox.js';
import '@material/web/icon/icon.js';
import '@material/web/progress/linear-progress.js';
import '@material/web/switch/switch.js';
import '@material/web/textfield/outlined-text-field.js';
import './styles.css';
import '../../ui/src/select-box.ts';
import { applyTheme } from './theme.mjs';
import { STRINGS } from './strings.mjs';
import { form, defaults, visible } from './form.mjs';

const api = window.deployer;
const panels = import.meta.glob('./targets/*.mjs', { eager: true, import: 'default' });

const state = {
  settings: { language: 'en', theme: 'system', motion: 'system', moments: 'window', sound: true, dimSum: true, look: 'modern', downloads: '' },
  info: {}, targets: null, wizard: null, jobs: new Map(), find: null, stop: null, instances: [], health: {}, moment: null, ask: null, removal: null, logs: null, toast: '', announce: '', verify: null,
};

// Bilingual shows English then Hong Kong Chinese; identical words are shown once.
const both = (en, zh) => (!zh || en === zh ? en : `${en} · ${zh}`);
const tr = (key) => { const w = STRINGS[key]; if (!w) return key; return state.settings.language === 'both' ? both(w[0], w[1]) : w[state.settings.language === 'zh-HK' ? 1 : 0]; };
const tx = (value) => {
  if (!value || typeof value !== 'object') return String(value ?? '');
  if (state.settings.language === 'both') return both(value.en ?? '', value['zh-HK']);
  return value[state.settings.language] ?? value.en ?? '';
};
// Dim sum surprise: one start in ten shows a dish for a few seconds, unless turned off.
const DISHES = [['🥟', 'Har gow', '蝦餃'], ['🥢', 'Siu mai', '燒賣'], ['🍞', 'Char siu bao', '叉燒包'], ['🥮', 'Egg tart', '蛋撻'], ['🍜', 'Cheung fun', '腸粉'], ['🧆', 'Lo mai gai', '糯米雞']];
function dimSumSurprise() {
  if (!state.settings.dimSum || Math.random() >= 0.1) return;
  const [emoji, en, zh] = DISHES[Math.floor(Math.random() * DISHES.length)];
  const el = document.createElement('div');
  el.className = 'dim-sum';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span class="dish" aria-hidden="true">${emoji}</span><span></span>`;
  el.lastChild.textContent = state.settings.language === 'zh-HK' ? zh : state.settings.language === 'both' ? `${en} · ${zh}` : en;
  el.addEventListener('click', () => el.remove());
  document.body.append(el);
  setTimeout(() => el.remove(), 4000);
}
// "Did you clean the mess yet?" at most once every three hours, outside quiet hours. Never takes focus.
const THREE_HOURS = 3 * 60 * 60 * 1000;
function quietNow() {
  const { quietFrom: a, quietTo: b } = state.settings; const h = new Date().getHours();
  return a === b ? false : a < b ? h >= a && h < b : h >= a || h < b;
}
async function checkCleanReminder() {
  const s = state.settings; const now = Date.now();
  if (!s.cleanReminder || state.clean || quietNow()) return;
  if (s.cleanLast && now - Date.parse(s.cleanLast) < THREE_HOURS) return;
  if (s.cleanUntil && now < Date.parse(s.cleanUntil)) return;
  state.clean = true;
  await safely(async () => { await api.settingsSet({ cleanLast: new Date(now).toISOString() }); state.settings = await api.settingsGet(); });
  draw();
}
function cleanCard() {
  if (!state.clean) return nothing;
  const close = () => { state.clean = false; draw(); };
  const later = () => safely(async () => { await api.settingsSet({ cleanUntil: new Date(Date.now() + THREE_HOURS).toISOString() }); state.settings = await api.settingsGet(); close(); });
  const off = () => safely(async () => { await api.settingsSet({ cleanReminder: false }); state.settings = await api.settingsGet(); close(); });
  return html`<aside class="clean" role="status" aria-live="polite"><strong>${tr('cleanTitle')}</strong><span>${tr('cleanLine')}</span>
    <div class="row"><md-text-button @click=${close}>${tr('dismiss')}</md-text-button><md-text-button @click=${later}>${tr('putOff')}</md-text-button><md-text-button @click=${off}>${tr('turnOff')}</md-text-button></div></aside>`;
}
const appName = () => state.settings.displayName || tr('app');
const route = () => location.hash.replace(/^#\/?/, '').split('/');
const go = (path) => { location.hash = `#/${path}`; };
const errorText = (error) => String(error?.message ?? error).replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, '');

let toastTimer;
function toast(message) {
  state.toast = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { state.toast = ''; draw(); }, 6000);
  draw();
}
const safely = async (work) => { try { return await work(); } catch (error) { toast(errorText(error)); } };

function sound(ok) {
  if (!state.settings.sound) return;
  const audio = new AudioContext();
  (ok ? [523, 659, 784] : [220, 165]).forEach((frequency, i) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.08, audio.currentTime + i * 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + i * 0.12 + 0.3);
    osc.connect(gain).connect(audio.destination);
    osc.start(audio.currentTime + i * 0.12);
    osc.stop(audio.currentTime + i * 0.12 + 0.32);
  });
  setTimeout(() => audio.close(), 900);
}

const copy = (value) => safely(async () => { await api.copy(value); toast(tr('copied')); });
const open = (url) => safely(() => api.open(url));

/* ---------- data ---------- */
async function detect() {
  state.targets = null;
  draw();
  state.targets = (await safely(() => api.targets())) ?? [];
  draw();
}

async function loadInstances() {
  state.instances = (await safely(() => api.instances())) ?? [];
  draw();
  for (const item of state.instances) checkHealth(item.id);
}

async function checkHealth(id) {
  state.health[id] = null;
  draw();
  state.health[id] = await safely(() => api.health(id));
  draw();
}

/* ---------- wizard ---------- */
async function startWizard(id, preset) {
  const wizard = { id, stage: 'options', values: preset ?? {}, fields: [], plan: null, busy: false, jobId: null, error: null };
  state.wizard = wizard;
  wizard.fields = (await safely(() => api.fields(id, wizard.values))) ?? [];
  wizard.values = defaults(wizard.fields, wizard.values);
  draw();
}

function setValue(name, value) {
  state.wizard.values = { ...state.wizard.values, [name]: value };
  state.wizard.error = null;
  draw();
}

const submitted = (w) => Object.fromEntries(w.fields.filter((f) => f.type === 'hidden' || visible(f, w.values)).map((f) => [f.name, w.values[f.name]]));

async function reviewPlan() {
  const w = state.wizard;
  w.busy = true;
  w.error = null;
  draw();
  const answer = await safely(() => api.plan(w.id, submitted(w)));
  w.busy = false;
  if (answer?.ok) Object.assign(w, { stage: 'review', plan: answer.plan, planId: answer.planId });
  else if (answer) w.error = answer.failure;
  draw();
  focusHeading();
}

async function deploy() {
  const w = state.wizard;
  const started = await safely(() => api.deploy(w.planId));
  if (!started) return;
  w.jobId = started.jobId;
  w.stage = 'progress';
  draw();
  focusHeading();
}

async function retry(values) {
  const w = state.wizard;
  state.moment = null;
  await startWizard(w.id, { ...w.values, ...values });
  go(`wizard/${w.id}`);
}

function stopRun(jobId, job) {
  job.cancelling = true;
  state.stop = null;
  api.cancel(jobId);
  draw();
}

// Some runs erase something first: the target says what stopping now would leave.
function cancelRun(w, job) {
  const warning = panels[`./targets/${w.id}.mjs`]?.stopWarning?.(job);
  if (!warning) return stopRun(w.jobId, job);
  state.stop = { ...warning, jobId: w.jobId };
  draw();
  document.querySelector('#stop-no')?.focus();
}

/* ---------- job events ---------- */
function jobOf(id) {
  if (!state.jobs.has(id)) state.jobs.set(id, { steps: new Map(), lines: [], end: null, cancelling: false });
  return state.jobs.get(id);
}

let drawQueued = false;
const drawSoon = () => { if (!drawQueued) { drawQueued = true; requestAnimationFrame(() => { drawQueued = false; draw(); }); } };

api.onEvent((event) => {
  if (event.type === 'confirm') {
    state.ask = { id: event.confirmId, ...event.question };
    draw();
    document.querySelector('#ask-no')?.focus();
    return;
  }
  const job = jobOf(event.jobId);
  Object.assign(job, { kind: event.job, instanceId: event.instanceId, action: event.action });
  if (event.type === 'log') {
    job.lines.push(event.line);
    if (job.lines.length > 600) job.lines.splice(0, job.lines.length - 600);
    return drawSoon();
  }
  if (event.type === 'step') {
    job.steps.set(event.step.id, { ...job.steps.get(event.step.id), ...event.step });
    const planned = state.wizard?.plan?.steps.find((s) => s.id === event.step.id);
    state.announce = `${tx(planned?.title ?? event.step.detail)}: ${tr(event.step.state)}`;
    return drawSoon();
  }
  job.end = event;
  state.ask = null;
  if (state.stop?.jobId === event.jobId) state.stop = null;
  if (event.job === 'deploy') {
    if (state.wizard?.jobId === event.jobId) state.wizard.stage = 'result';
    ended(event);
  } else {
    if (event.type === 'failure') state.moment = { ...event, action: true };
    else if (event.action === 'logs') state.logs = { instanceId: event.instanceId, text: event.result.text };
    else if (event.action === 'duplicate' && event.result.values) {
      const item = state.instances.find((i) => i.id === event.instanceId);
      if (item) startWizard(item.target, event.result.values).then(() => go(`wizard/${item.target}`));
    } else if (event.type === 'result') toast(tx(event.result.detail) || tr('done'));
    else toast(tr('cancelledTitle'));
    if (event.action !== 'logs') loadInstances();
  }
  draw();
});

let momentTimer;
function ended(event) {
  if (event.type === 'cancelled') return;
  const ok = event.type === 'result';
  sound(ok);
  const done = ok && event.result.title ? tx(event.result.title) : tr('succeeded');
  state.announce = ok ? done : tr('failedTitle');
  if (state.settings.moments === 'notification') return toast(ok ? `${done} ${event.result.url ?? ''}` : `${tr('failedTitle')}: ${tx(event.failure.message)}`);
  state.moment = event;
  clearTimeout(momentTimer);
  if (ok) momentTimer = setTimeout(closeMoment, 8000);
  requestAnimationFrame(() => document.querySelector('.moment')?.focus());
}

function closeMoment() {
  if (!state.moment) return;
  clearTimeout(momentTimer);
  state.moment = null;
  draw();
  focusHeading();
}

/* ---------- views ---------- */
const icon = (name) => html`<md-icon aria-hidden="true">${name}</md-icon>`;

function provenance() {
  const when = state.info.source?.committed;
  const lang = state.settings.language === 'zh-HK' ? 'zh-HK' : 'en-CA';
  const stamp = when ? new Date(when).toLocaleString(lang, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZoneName: 'short' }) : null;
  return `${tr('version')} ${state.info.version ?? '?'} · ${stamp ? `${tr('updated')} ${stamp}` : tr('updatedUnknown')}`;
}

function home() {
  return html`
    <p class="provenance muted">${provenance()}</p>
    <h1 tabindex="-1">${tr('chooseTarget')}</h1>
    <md-text-button @click=${detect}>${tr('checkAgain')}</md-text-button>
    ${state.targets === null ? html`<p role="status">${tr('checking')}</p><md-linear-progress indeterminate aria-label=${tr('checking')}></md-linear-progress>` : html`
      <div class="grid">${state.targets.map((t) => html`
        <section class="card" aria-labelledby="t-${t.id}">
          <h2 id="t-${t.id}">${tx(t.title)}</h2>
          <p>${tx(t.summary)}</p>
          <span class="chip ${t.available ? 'ok' : ''}">${icon(t.available ? 'check_circle' : 'block')}${tr(t.available ? 'ready' : 'notReady')}</span>
          <p class="muted">${tx(t.why)}</p>
          ${t.facts?.length ? html`<dl>${t.facts.map(([k, v]) => html`<dt>${tx(k)}</dt><dd>${tx(v)}</dd>`)}</dl>` : nothing}
          <div class="row end">
            <md-filled-button ?disabled=${!t.available} aria-label="${tr('setUp')}: ${tx(t.title)}" @click=${() => startWizard(t.id).then(() => go(`wizard/${t.id}`))}>${tr('setUp')}</md-filled-button>
            ${t.fix ? html`<md-outlined-button @click=${() => safely(async () => { const done = await api.call(t.id, t.fix.call, {}); toast(tx(done?.message)); })}>${tx(t.fix.label)}</md-outlined-button>` : nothing}
            ${t.link ? html`<md-text-button @click=${() => open(t.link)}>${tr('learnMore')}</md-text-button>` : nothing}
          </div>
        </section>`)}
      </div>`}`;
}

function stepList(planned, job) {
  const ids = [...new Set([...planned.map((s) => s.id), ...(job ? job.steps.keys() : [])])];
  const icons = { pending: 'radio_button_unchecked', running: 'progress_activity', done: 'check_circle', failed: 'error', skipped: 'remove_circle' };
  return html`<ol class="steps">${ids.map((id) => {
    const plan = planned.find((s) => s.id === id);
    const live = job?.steps.get(id);
    const status = live?.state ?? 'pending';
    return html`<li class=${status}>${icon(icons[status])}<div><strong>${tx(plan?.title ?? live?.detail ?? id)}</strong>
      <span class="muted">${job ? tr(status) : ''}</span><br><span class="muted">${tx(live?.detail ?? plan?.detail ?? '')}</span>
      ${status === 'running' && live?.progress !== undefined ? html`<md-linear-progress .value=${live.progress} aria-label=${tx(plan?.title ?? id)}></md-linear-progress>` : nothing}</div></li>`;
  })}</ol>`;
}

const failureFacts = (failure) => html`
  <p><strong>${tx(failure.message)}</strong></p>
  <dl>
    ${failure.step ? html`<dt>${tr('failedStep')}</dt><dd>${tx(state.wizard?.plan?.steps.find((s) => s.id === failure.step.id)?.title ?? failure.step.id)}</dd>` : nothing}
    ${failure.command ? html`<dt>${tr('command')}</dt><dd><code>${failure.command}</code></dd>` : nothing}
    ${failure.code !== undefined && failure.code !== null ? html`<dt>${tr('exitCode')}</dt><dd>${failure.code}</dd>` : nothing}
  </dl>
  ${failure.tail?.length ? html`<pre tabindex="0" aria-label=${tr('lastOutput')}>${failure.tail.join('\n')}</pre>` : nothing}
  <div><h2>${tr('whatNow')}</h2><ul>${failure.recovery.map((r) => html`<li>${tx(r.text ?? r)}
    ${r.values && state.wizard ? html`<md-text-button @click=${(e) => { e.stopPropagation(); retry(r.values); }}>${tr('tryAgain')}</md-text-button>` : nothing}</li>`)}</ul></div>`;

const leftFacts = (left) => (left?.length
  ? html`<div><h2>${tr('leftBehind')}</h2><ul>${left.map((l) => html`<li>${tx(l)}</li>`)}</ul></div>`
  : html`<p>${tr('nothingLeft')}</p>`);

const resultFacts = (result) => html`
  ${result.url ? html`<p class="url">${result.url}</p>
    <div class="row"><md-filled-button @click=${(e) => { e.stopPropagation(); open(result.url); }}>${tr('open')}</md-filled-button>
    <md-outlined-button @click=${(e) => { e.stopPropagation(); copy(result.url); }}>${tr('copyLink')}</md-outlined-button></div>` : nothing}
  ${result.ssh ? html`<dl><dt>${tr('sshCommand')}</dt><dd><code>${result.ssh.command}</code> <md-text-button @click=${(e) => { e.stopPropagation(); copy(result.ssh.command); }}>${tr('copy')}</md-text-button></dd>
    <dt>${tr('thenOpen')}</dt><dd><code>${result.ssh.then}</code></dd></dl>` : nothing}
  <ul>${result.notes.map((n) => html`<li>${tx(n)}</li>`)}</ul>`;

function wizard() {
  const w = state.wizard;
  const target = state.targets?.find((t) => t.id === w.id);
  const job = w.jobId ? jobOf(w.jobId) : null;
  const stages = ['options', 'review', 'progress', 'result'];
  const Panel = panels[`./targets/${w.id}.mjs`];
  return html`
    <h1 tabindex="-1">${tx(target?.title ?? w.id)}</h1>
    <ol class="stages">${stages.map((s) => html`<li aria-current=${w.stage === s ? 'step' : 'false'}>${tr(s)}</li>`)}</ol>
    ${w.stage === 'options' ? html`
      ${Panel?.top ? html`<div id="panel"></div>` : nothing}
      <form class="form" @submit=${(e) => { e.preventDefault(); reviewPlan(); }} @keydown=${(e) => { if (e.key === 'Enter' && e.target.tagName === 'MD-OUTLINED-TEXT-FIELD') reviewPlan(); }}>
        ${form({ fields: w.fields, values: w.values, tx, tr, set: setValue, browse: async (name, kind) => { const path = await safely(() => api.pick(kind)); if (path) setValue(name, path); } })}
        ${Panel && !Panel.top ? html`<div id="panel"></div>` : nothing}
        ${w.error ? html`<div class="card error" role="alert">${failureFacts(w.error)}</div>` : nothing}
        ${w.busy ? html`<p role="status">${tr('planning')}</p><md-linear-progress indeterminate aria-label=${tr('planning')}></md-linear-progress>` : nothing}
        <div class="row"><md-outlined-button type="button" @click=${() => go('home')}>${tr('back')}</md-outlined-button>
          <md-filled-button type="button" ?disabled=${w.busy} @click=${reviewPlan}>${tr('reviewPlan')}</md-filled-button></div>
      </form>` : nothing}
    ${w.stage === 'review' ? html`
      ${w.plan.warnings.length ? html`<section class="card warning"><h2>${tr('warnings')}</h2><ul>${w.plan.warnings.map((x) => html`<li>${tx(x)}</li>`)}</ul></section>` : nothing}
      <section class="card"><h2>${tr('willCreate')}</h2><dl>${w.plan.creates.map((c) => html`<dt>${tx(c.kind)}</dt><dd>${tx(c.name)}${c.cost ? html` (${tx(c.cost)})` : nothing}</dd>`)}</dl></section>
      <section class="card"><h2>${tr('steps')}</h2>${stepList(w.plan.steps)}</section>
      <div class="row"><md-outlined-button @click=${() => { w.stage = 'options'; draw(); }}>${tr('back')}</md-outlined-button><md-filled-button class=${w.plan.danger ? 'danger' : ''} @click=${deploy}>${w.plan.deployLabel ? tx(w.plan.deployLabel) : tr('deploy')}</md-filled-button></div>` : nothing}
    ${w.stage === 'progress' || w.stage === 'result' ? html`
      ${w.stage === 'result' && job.end ? html`<section class="card ${job.end.type === 'failure' ? 'error' : ''}">
        <h2>${job.end.type === 'result' && job.end.result.title ? tx(job.end.result.title) : tr(job.end.type === 'result' ? 'succeeded' : job.end.type === 'failure' ? 'failedTitle' : 'cancelledTitle')}</h2>
        ${job.end.type === 'result' ? resultFacts(job.end.result) : nothing}
        ${job.end.type === 'result' && Panel?.after ? html`<div class="after" data-record=${job.end.result.record.id}></div>` : nothing}
        ${job.end.type === 'failure' ? html`${failureFacts(job.end.failure)}${leftFacts(job.end.left)}` : nothing}
        ${job.end.type === 'cancelled' ? leftFacts(job.end.left) : nothing}
        <div class="row">
          <md-filled-tonal-button @click=${() => go('instances')}>${tr('openInstances')}</md-filled-tonal-button>
          ${job.end.type === 'result' ? nothing : html`<md-outlined-button @click=${() => retry({})}>${tr('tryAgain')}</md-outlined-button>`}
          <md-text-button @click=${() => go('home')}>${tr('deployAnother')}</md-text-button>
        </div></section>` : nothing}
      <section class="card">${stepList(w.plan.steps, job)}
        ${w.stage === 'progress' ? html`<div class="row"><md-outlined-button ?disabled=${job.cancelling} @click=${() => cancelRun(w, job)}>${tr(job.cancelling ? 'cancelling' : 'cancel')}</md-outlined-button></div>` : nothing}
      </section>
      <section class="card"><h2>${tr('output')}</h2><pre class="log" tabindex="0" aria-label=${tr('output')}>${job.lines.join('\n')}</pre></section>` : nothing}`;
}

function instances() {
  const busy = (id) => [...state.jobs.values()].some((j) => j.instanceId === id && !j.end);
  const act = (item, name) => safely(async () => { await api.action(item.id, name, {}); draw(); });
  const time = (iso) => new Date(iso).toLocaleString(state.settings.language === 'zh-HK' ? 'zh-HK' : 'en-CA', { hour12: false });
  return html`
    <h1 tabindex="-1">${tr('instances')}</h1>
    <md-text-button @click=${loadInstances}>${tr('refresh')}</md-text-button>
    ${state.instances.length === 0 ? html`<p>${tr('noInstances')}</p>` : nothing}
    ${state.instances.map((item) => {
      const health = state.health[item.id];
      const can = (name) => item.actions.includes(name);
      const button = (name, label = name) => (can(name) ? html`<md-outlined-button ?disabled=${busy(item.id)} aria-label="${tr(label)}: ${item.name}" @click=${() => act(item, name)}>${tr(label)}</md-outlined-button>` : nothing);
      return html`<section class="card" aria-labelledby="i-${item.id}">
        <div class="row"><h2 id="i-${item.id}">${item.name}</h2>
          <span class="chip ${health && !health.pending ? (health.ok ? 'ok' : 'bad') : ''}">${icon(health && !health.pending ? (health.ok ? 'check_circle' : 'error') : 'hourglass_empty')}${health ? tr(health.pending ? 'waitingAddress' : health.ok ? 'healthy' : 'unhealthy') : tr('checking')}</span></div>
        <dl>
          <dt>${tr('target')}</dt><dd>${tx(state.targets?.find((t) => t.id === item.target)?.title ?? item.target)}</dd>
          <dt>${tr('version')}</dt><dd>${tx(item.version ?? '')}</dd>
          <dt>${tr('health')}</dt><dd>${health ? tx(health.detail) : tr('checking')}</dd>
          <dt>${tr('checkedAt')}</dt><dd>${health?.checkedAt ? time(health.checkedAt) : ''}</dd>
          ${item.url ? html`<dt>${tr('link')}</dt><dd>${item.url}</dd>` : nothing}
          ${item.tunnel ? html`<dt>${tr('sshCommand')}</dt><dd><code>${item.tunnel.command}</code></dd>` : nothing}
        </dl>
        ${busy(item.id) ? html`<md-linear-progress indeterminate aria-label=${tr('running')}></md-linear-progress>` : nothing}
        <div class="row">
          ${button('start')}${button('stop')}${button('restart')}
          ${item.url ? html`<md-filled-tonal-button aria-label="${tr('open')}: ${item.name}" @click=${() => open(item.url)}>${tr('open')}</md-filled-tonal-button>
            <md-outlined-button aria-label="${tr('copyLink')}: ${item.name}" @click=${() => copy(item.url)}>${tr('copyLink')}</md-outlined-button>` : nothing}
          ${!item.url && panels[`./targets/${item.target}.mjs`]?.after ? html`<md-filled-tonal-button aria-label="${tr('findAddress')}: ${item.name}" @click=${() => { state.find = item; draw(); document.querySelector('#find-close')?.focus(); }}>${tr('findAddress')}</md-filled-tonal-button>` : nothing}
          ${button('logs')}${button('update')}${button('duplicate')}
          ${can('remove') ? html`<md-text-button ?disabled=${busy(item.id)} aria-label="${tr('remove')}: ${item.name}" @click=${() => safely(async () => { state.removal = { item, preview: await api.removal(item.id), deleteData: false }; draw(); document.querySelector('#remove-no')?.focus(); })}>${tr('remove')}</md-text-button>` : nothing}
          <md-text-button aria-label="${tr('refresh')}: ${item.name}" @click=${() => checkHealth(item.id)}>${tr('refresh')}</md-text-button>
        </div>
      </section>`;
    })}`;
}

function settingsView() {
  const s = state.settings;
  const set = (patch) => safely(async () => { await api.settingsSet(patch); state.settings = await api.settingsGet(); applyTheme(state.settings); draw(); });
  const from = (key) => html`<span class="from muted">${(s.fromFile ?? []).includes(key) ? tr('fromFile') : `${tr('fromDefault')} ${String(s.defaults?.[key] ?? '') || tr('empty')}`}</span>`;
  const why = (key) => html`<details class="why"><summary>${tr('whatThisDoes')}</summary><p>${tr(`why_${key}`)}</p>${from(key)}</details>`;
  const select = (key, label, options) => html`<div><mr-select block label=${tr(label)} ?plain=${s.look === 'plain'} .options=${options.map(([value, text]) => ({ value: String(value), label: text }))} .value=${String(s[key])} @change=${(e) => e.target.value !== String(s[key]) && set({ [key]: /^\d+$/.test(e.target.value) ? Number(e.target.value) : e.target.value })}></mr-select>${why(key)}</div>`;
  const hours = Array.from({ length: 24 }, (_, h) => [String(h), `${String(h).padStart(2, '0')}:00`]);
  return html`
    <h1 tabindex="-1">${tr('settings')}</h1>
    <div class="form">
      ${select('language', 'language', [['en', 'English'], ['zh-HK', '繁體中文（香港）'], ['both', 'English · 繁體中文（香港）']])}
      ${select('look', 'look', [['modern', tr('lookModern')], ['plain', tr('lookPlain')]])}
      ${select('theme', 'theme', [['system', tr('system')], ['light', tr('light')], ['dark', tr('dark')]])}
      ${select('motion', 'motion', [['system', tr('system')], ['full', tr('motionFull')], ['reduced', tr('motionReduced')]])}
      ${select('moments', 'moments', [['window', tr('momentsWindow')], ['notification', tr('momentsNotification')]])}
      <label class="check"><md-switch aria-label=${tr('sound')} ?selected=${s.sound} @change=${(e) => set({ sound: e.target.selected })}></md-switch><span>${tr('sound')}</span></label>${why('sound')}
      <div class="pick"><md-outlined-text-field label=${tr('displayName')} .value=${s.displayName} placeholder=${tr('app')} maxlength="60" @change=${(e) => set({ displayName: e.target.value })}></md-outlined-text-field>
        <md-text-button ?disabled=${!s.displayName} @click=${() => set({ displayName: '' })}>${tr('resetName')}</md-text-button></div>${why('displayName')}
      <label class="check"><md-switch aria-label=${tr('cleanReminder')} ?selected=${s.cleanReminder} @change=${(e) => set({ cleanReminder: e.target.selected })}></md-switch><span>${tr('cleanReminder')}</span></label>${why('cleanReminder')}
      <div class="row">${select('quietFrom', 'quietFrom', hours)}${select('quietTo', 'quietTo', hours)}</div>
      <label class="check"><md-switch aria-label=${tr('dimSum')} ?selected=${s.dimSum} @change=${(e) => set({ dimSum: e.target.selected })}></md-switch><span>${tr('dimSum')}<br><span class="muted">${tr('dimSumHelp')}</span></span></label>${why('dimSum')}
      <div class="pick"><md-outlined-text-field label=${tr('downloads')} .value=${s.downloads} readonly></md-outlined-text-field>
        <md-outlined-button @click=${() => safely(async () => { const path = await api.pick('folder'); if (path) await set({ downloads: path }); })}>${tr('browse')}</md-outlined-button></div>${why('downloads')}
    </div>`;
}

// The 🐤 page: what the app is doing right now and what it did, so nobody has to wonder.
function confusionView() {
  const jobs = [...state.jobs.entries()].map(([id, j]) => ({ ...j, id }));
  return html`
    <h1 tabindex="-1">🐤 ${tr('confusionTitle')}</h1>
    <p>${tr('confusionIntro')}</p>
    ${jobs.length ? jobs.map((j) => html`<section class="card"><h2>${j.id}</h2>
      <p class="muted">${j.end ? tr('confusionDone') : tr('confusionRunning')}</p>
      ${j.steps?.size ? html`<ul>${[...j.steps.entries()].map(([k, st]) => html`<li>${k}: ${st.state ?? st.status ?? ''}</li>`)}</ul>` : nothing}
      ${j.lines?.length ? html`<pre>${j.lines.slice(-40).join('\n')}</pre>` : nothing}</section>`)
      : html`<section class="card"><p>${tr('confusionNothing')}</p></section>`}`;
}

function sourceView() {
  const source = state.info.source;
  return html`
    <h1 tabindex="-1">${tr('source')}</h1>
    <p>${tr('sourceIntro')}</p>
    <section class="card">
      <dl><dt>${tr('appVersion')}</dt><dd>${state.info.version}</dd>
        ${source ? html`<dt>${tr('commit')}</dt><dd><code>${source.commit}</code></dd><dt>${tr('checksum')}</dt><dd><code>${source.sha256}</code></dd>` : nothing}</dl>
      ${!source ? html`<p>${tr('noSource')}</p>` : nothing}
      ${source?.modified ? html`<p>${tr('uncommitted')}</p>` : nothing}
      ${source?.commit === 'unknown' ? html`<p>${tr('unknownCommit')}</p>` : nothing}
      <div class="row">
        <md-outlined-button ?disabled=${!source} @click=${() => safely(async () => { state.verify = await api.verifySource(); draw(); })}>${tr('verify')}</md-outlined-button>
        ${source && source.commit !== 'unknown' ? html`<md-text-button @click=${() => open(`https://github.com/Ding-Ding-Projects/material-radicle/commit/${source.commit}`)}>${tr('open')}</md-text-button>` : nothing}
      </div>
      ${state.verify ? html`<p role="status">${state.verify.ok ? tr('verified') : tx(state.verify.message)}</p>` : nothing}
    </section>`;
}

function overlays() {
  const m = state.moment;
  const r = state.removal;
  const q = state.ask;
  return html`
    ${m && m.type === 'result' ? html`<div class="moment success" role="dialog" aria-modal="true" aria-labelledby="moment-title" tabindex="-1" @click=${closeMoment}>
      <span class="ring"></span>
      <div><md-icon class="big" aria-hidden="true">rocket_launch</md-icon><h1 id="moment-title">${m.result.title ? tx(m.result.title) : tr('succeeded')}</h1>
        <p>${m.result.record.name} · ${tx(state.targets?.find((t) => t.id === m.target)?.title ?? m.target)}</p>
        ${resultFacts(m.result)}<p class="muted">${tr('clickToContinue')}</p>
        <md-text-button @click=${closeMoment}>${tr('close')}</md-text-button></div></div>` : nothing}
    ${m && m.type === 'failure' ? html`<div class="moment failure" role="alertdialog" aria-modal="true" aria-labelledby="moment-title" tabindex="-1">
      <div><md-icon class="big" aria-hidden="true">heart_broken</md-icon><h1 id="moment-title">${tr('failedTitle')}</h1>
        ${failureFacts(m.failure)}${leftFacts(m.left)}
        <md-filled-button @click=${closeMoment}>${tr('dismiss')}</md-filled-button></div></div>` : nothing}
    ${state.logs ? html`<div class="scrim"><div class="dialog" role="dialog" aria-modal="true" aria-label=${tr('logs')}>
      <h2>${tr('logs')}</h2><pre tabindex="0">${state.logs.text}</pre>
      <div class="row"><md-outlined-button @click=${() => copy(state.logs.text)}>${tr('copy')}</md-outlined-button><md-filled-button @click=${() => { state.logs = null; draw(); }}>${tr('close')}</md-filled-button></div></div></div>` : nothing}
    ${r ? html`<div class="scrim"><div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="remove-title">
      <h2 id="remove-title">${tr('removeTitle')}</h2>
      ${r.preview.removes.length ? html`<div><strong>${tr('willRemove')}</strong><dl>${r.preview.removes.map((x) => html`<dt>${tx(x.kind)}</dt><dd>${tx(x.name)}</dd>`)}</dl></div>` : nothing}
      ${r.preview.data.length ? html`<div><strong>${tr('dataKept')}</strong><dl>${r.preview.data.map((x) => html`<dt>${tx(x.kind)}</dt><dd>${tx(x.name)}</dd>`)}</dl></div>
        <label class="check"><md-checkbox touch-target="wrapper" .checked=${r.deleteData} @change=${(e) => { r.deleteData = e.target.checked; draw(); }}></md-checkbox><span>${tr('deleteData')}</span></label>` : nothing}
      <div class="row"><md-outlined-button id="remove-no" @click=${() => { state.removal = null; draw(); }}>${tr('cancel')}</md-outlined-button>
        <md-filled-button ?disabled=${!r.preview.removes.length && !r.deleteData} @click=${() => safely(async () => { state.removal = null; await api.action(r.item.id, 'remove', { deleteData: r.deleteData }); draw(); })}>${tr('remove')}</md-filled-button></div></div></div>` : nothing}
    ${q ? html`<div class="scrim"><div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="ask-title">
      <h2 id="ask-title">${tx(q.title)}</h2><p>${tx(q.body)}</p>
      ${q.facts?.length ? html`<pre tabindex="0">${q.facts.map(tx).join('\n')}</pre>` : nothing}
      <div class="row"><md-outlined-button id="ask-no" @click=${() => answer(false)}>${tr('cancel')}</md-outlined-button><md-filled-button @click=${() => answer(true)}>${tx(q.confirmLabel)}</md-filled-button></div></div></div>` : nothing}
    ${state.find ? html`<div class="scrim"><div class="dialog" role="dialog" aria-modal="true" aria-label="${tr('findAddress')}: ${state.find.name}">
      <div class="after" data-record=${state.find.id}></div>
      <div class="row"><md-outlined-button id="find-close" @click=${() => { state.find = null; loadInstances(); }}>${tr('close')}</md-outlined-button></div></div></div>` : nothing}
    ${state.stop ? html`<div class="scrim"><div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="stop-title">
      <h2 id="stop-title">${tx(state.stop.title)}</h2><p>${tx(state.stop.body)}</p><ul>${state.stop.facts.map((x) => html`<li>${tx(x)}</li>`)}</ul>
      <div class="row"><md-outlined-button id="stop-no" @click=${() => { state.stop = null; draw(); }}>${tx(state.stop.keepLabel)}</md-outlined-button>
        <md-filled-button class="danger" @click=${() => stopRun(state.stop.jobId, jobOf(state.stop.jobId))}>${tx(state.stop.confirmLabel)}</md-filled-button></div></div></div>` : nothing}
    ${state.toast ? html`<div class="toast" role="status">${state.toast}</div>` : nothing}
    <div class="sr" aria-live="polite">${state.announce}</div>`;
}

function answer(yes) {
  api.answer(state.ask.id, yes);
  state.ask = null;
  draw();
}

const PAGES = [['home', 'home'], ['instances', 'dns'], ['confusion', 'help'], ['settings', 'settings'], ['source', 'code']];

function draw() {
  const [page] = route();
  const current = page === 'wizard' && state.wizard ? 'wizard' : PAGES.some(([p]) => p === page) ? page : 'home';
  const modal = !!(state.moment || state.removal || state.ask || state.logs || state.find || state.stop);
  const log = document.querySelector('pre.log');
  const follow = !log || log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  render(html`
    <a class="skip" href="#main" @click=${(e) => { e.preventDefault(); document.querySelector('#main').focus(); }}>${tr('skip')}</a>
    <div ?inert=${modal}>
      <header><span class="brand"><img src="./icon.svg" alt="">${appName()}</span>
        <nav aria-label=${appName()}>${PAGES.map(([p, i]) => html`<a href="#/${p}" aria-current=${current === p ? 'page' : 'false'} aria-label=${p === 'confusion' ? tr('confusionName') : nothing}>${p === 'confusion' ? html`<span aria-hidden="true">🐤</span>` : html`${icon(i)}${tr(p)}`}</a>`)}</nav></header>
      <main id="main" tabindex="-1">${{ home, wizard, instances, confusion: confusionView, settings: settingsView, source: sourceView }[current]()}</main>
    </div>
    ${overlays()}${cleanCard()}`, document.querySelector('#root'));
  document.title = appName();
  const after = document.querySelector('pre.log');
  if (after && follow) after.scrollTop = after.scrollHeight;
  mountPanel();
  mountAfter();
}

// What a target shows after its run, or from Instances while its address is still unknown.
function mountAfter() {
  for (const holder of document.querySelectorAll('div.after')) {
    const id = holder.dataset.record;
    if (holder.dataset.mounted === id) continue;
    const job = [...state.jobs.values()].find((j) => j.end?.result?.record?.id === id);
    const record = state.instances.find((i) => i.id === id) ?? job?.end.result.record;
    const panel = record && panels[`./targets/${record.target}.mjs`];
    if (!panel?.after) continue;
    holder.dataset.mounted = id;
    panel.after(holder, { record, t: tx, call: (name, args) => api.call(record.target, name, args), open, copy, changed: loadInstances });
  }
}

function mountPanel() {
  const holder = document.querySelector('#panel');
  const panel = state.wizard && panels[`./targets/${state.wizard.id}.mjs`];
  if (!holder || !panel) return;
  const id = state.wizard.id;
  // A panel may return a function that is called after every redraw.
  if (holder.dataset.mounted === id) return holder.update?.();
  if (!state.wizard.fields.length) return;
  holder.dataset.mounted = id;
  holder.replaceChildren();
  const content = document.createElement('div');
  holder.append(content);
  holder.update = panel.mount(content, {
    values: () => state.wizard.values, setValue, call: (name, args) => api.call(id, name, args), t: tx, lang: state.settings.language,
    // What both programs ask for stays filled in when the program is switched.
    open: (target) => {
      const keep = ['name', 'cpus', 'memory', 'network', 'dataGb', 'folder', 'publicOk'];
      const preset = Object.fromEntries(Object.entries(state.wizard.values).filter(([name]) => keep.includes(name)));
      return startWizard(target, preset).then(() => go(`wizard/${target}`));
    },
  });
}

const focusHeading = () => requestAnimationFrame(() => document.querySelector('main h1')?.focus());

addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (state.ask) return answer(false);
  if (state.stop || state.find) { state.stop = null; state.find = null; return draw(); }
  if (state.moment) return closeMoment();
  if (state.removal || state.logs) { state.removal = null; state.logs = null; draw(); }
});
addEventListener('hashchange', () => {
  const [page] = route();
  if (page === 'instances') loadInstances();
  draw();
  focusHeading();
});
for (const query of ['(prefers-color-scheme: dark)', '(prefers-reduced-motion: reduce)']) matchMedia(query).addEventListener('change', () => applyTheme(state.settings));

state.settings = await api.settingsGet();
applyTheme(state.settings);
dimSumSurprise();
checkCleanReminder();
setInterval(checkCleanReminder, 60_000);
state.info = await api.info();
if (route()[0] === 'instances') loadInstances();
draw();
detect();
