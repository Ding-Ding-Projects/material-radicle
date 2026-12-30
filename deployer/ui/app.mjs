// The page. It only talks to the main process through window.deployer.
import { html, render, nothing } from 'lit';
import '@fontsource-variable/google-sans-flex/rond.css';
import '@fontsource-variable/google-sans-code';
import 'material-symbols/rounded.css';
import '../../ui/src/styles/material-tokens.css';
import './styles.css';
import './material.css';
import '../../ui/src/select-box.ts';
import { shared, startShared, sharedPath } from './shared.mjs';
import { applyTheme } from './theme.mjs';
import { movingScreen } from './motion.mjs';
import { api, state, app, tr, tx, icon, button, toast, safely, focusHeading, titleOf, open, errorText, copy } from './common.mjs';
import { billTable } from './bill.mjs';
import { targetScreen, missingScreen, detect, provenance } from './views/target.mjs';
import { wizardScreen, startWizard, setValue, jobOf, linkBox, sshBox, failureDetail, resultFacts, cancelJob } from './views/wizard.mjs';
import { instancesScreen, detailScreen, removeScreen, loadInstances, checkHealth, openRemoval, loadLogs } from './views/instances.mjs';
import { settingsScreen, sourceScreen, confusionScreen } from './views/pages.mjs';

const panels = import.meta.glob('./targets/*.mjs', { eager: true, import: 'default' });

// Dim sum surprise: one start in ten shows a dish for a few seconds, unless turned off.
const DISHES = [['🥟', 'Har gow', '蝦餃'], ['🥢', 'Siu mai', '燒賣'], ['🍞', 'Char siu bao', '叉燒包'], ['🥮', 'Egg tart', '蛋撻'], ['🍜', 'Cheung fun', '腸粉'], ['🧆', 'Lo mai gai', '糯米雞']];
function dimSumSurprise() {
  if (!state.settings.dimSum || Math.random() >= 0.1) return;
  const [emoji, en, zh] = DISHES[Math.floor(Math.random() * DISHES.length)];
  const el = document.createElement('div');
  el.className = 'dim-sum';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span class="dish" aria-hidden="true">${emoji}</span><span></span>`;
  el.lastChild.textContent = tx({ en, 'zh-HK': zh });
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
const remember = (patch) => safely(async () => { await api.settingsSet(patch); state.settings = await api.settingsGet(); });
async function checkCleanReminder() {
  const s = state.settings; const now = Date.now();
  if (!s.cleanReminder || state.clean || quietNow()) return;
  if (s.cleanLast && now - Date.parse(s.cleanLast) < THREE_HOURS) return;
  if (s.cleanUntil && now < Date.parse(s.cleanUntil)) return;
  state.clean = true;
  await remember({ cleanLast: new Date(now).toISOString() });
  draw();
}
function cleanCard() {
  if (!state.clean) return nothing;
  const close = () => { state.clean = false; draw(); };
  return html`<aside class="clean" role="status" aria-live="polite"><strong>${tr('cleanTitle')}</strong><span>${tr('cleanLine')}</span>
    <div class="row">${button(tr('dismiss'), { kind: 'text', on: close })}
      ${button(tr('putOff'), { kind: 'text', on: async () => { await remember({ cleanUntil: new Date(Date.now() + THREE_HOURS).toISOString() }); close(); } })}
      ${button(tr('turnOff'), { kind: 'text', on: async () => { await remember({ cleanReminder: false }); close(); } })}</div></aside>`;
}

const appName = () => state.settings.displayName || tr('app');
const route = () => location.hash.replace(/^#\/?/, '').split('/');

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

/* ---------- job events ---------- */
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
  Object.assign(job, { kind: event.job, instanceId: event.instanceId, action: event.action, target: event.target });
  if (event.type === 'log') {
    job.lines.push(event.line);
    if (job.lines.length > 600) job.lines.splice(0, job.lines.length - 600);
    return drawSoon();
  }
  if (event.type === 'step') {
    const before = job.steps.get(event.step.id);
    const next = { ...before, ...event.step };
    if (next.state === 'running' && before?.state !== 'running') next.startedAt = Date.now();
    if (next.state === 'done' || next.state === 'failed') next.endedAt = Date.now();
    const planned = job.kind === 'deploy' ? state.wizard?.plan?.steps.find((s) => s.id === event.step.id) : undefined;
    if (planned) next.title = planned.title;
    job.steps.set(event.step.id, next);
    state.announce = `${tx(planned?.title ?? event.step.detail)}: ${tr(event.step.state)}`;
    return drawSoon();
  }
  job.end = event;
  job.ended = Date.now();
  state.ask = null;
  if (state.stop?.jobId === event.jobId) state.stop = null;
  if (event.job === 'deploy') {
    if (state.wizard?.jobId === event.jobId) state.wizard.stage = 'result';
    ended(event);
    loadInstances();
  } else {
    if (event.type === 'failure') state.moment = { ...event, action: true };
    else if (event.action === 'logs') state.logs[event.instanceId] = event.result.text;
    else if (event.result?.text) state.sheet = { title: event.action, text: event.result.text };
    else if (event.action === 'duplicate' && event.result.values) {
      const item = state.instances.find((i) => i.id === event.instanceId);
      if (item) startWizard(item.target, event.result.values);
    } else if (event.type === 'result') toast(tx(event.result.detail) || tr('done'));
    else toast(tr('cancelledTitle'));
    if (event.action !== 'logs' && event.action !== 'workflow') loadInstances();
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
  // The first person to register owns the new host, so open it right away.
  if (ok && event.result.url && !event.result.record?.account && state.settings.openOwner) open(event.result.url);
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

/* ---------- overlays ---------- */
function closeSheet() {
  state.sheet = null;
  draw();
}

function answer(yes) {
  api.answer(state.ask.id, yes);
  state.ask = null;
  draw();
}

function overlays() {
  const m = state.moment;
  const q = state.ask;
  const flashed = m?.type === 'result' && panels[`./targets/${m.target}.mjs`]?.after;
  return html`
    ${m && m.type === 'result' ? html`<div class="moment success" role="dialog" aria-modal="true" aria-labelledby="moment-title" tabindex="-1" @click=${closeMoment}>
      <span class="ring"></span>
      <div>${icon('rocket_launch', 96)}<h1 id="moment-title">${m.result.title ? tx(m.result.title) : tr('succeeded')}</h1>
        <p>${m.result.record.name} · ${titleOf(m.target)}</p>
        ${m.result.url ? linkBox(m.result.url) : nothing}${m.result.ssh ? sshBox(m.result.ssh) : nothing}
        ${flashed ? nothing : html`<p>${m.result.record.account ? tr('signInAs', m.result.record.account) : tr('firstOwns')}</p>`}
        <p class="muted">${tr('clickToContinue')}</p>${button(tr('close'), { kind: 'filled', on: closeMoment })}</div></div>` : nothing}
    ${m && m.type === 'failure' ? html`<div class="moment failure" role="alertdialog" aria-modal="true" aria-labelledby="moment-title" tabindex="-1">
      <div>${icon('heart_broken', 96)}<h1 id="moment-title">${tr('failedTitle')}</h1>
        <p><strong>${tx(m.failure.message)}</strong></p>${failureDetail(m.failure, m.left, m.action ? [] : state.wizard?.plan?.steps ?? [], !m.action)}
        ${button(tr('dismiss'), { kind: 'filled', on: closeMoment })}</div></div>` : nothing}
    ${state.sheet ? html`<div class="scrim"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <h2 id="sheet-title">${tr(state.sheet.title)}</h2><pre tabindex="0">${state.sheet.text}</pre>
      <div class="row end">${button(tr('copy'), { kind: 'outlined', on: () => copy(state.sheet.text) })}${button(tr('close'), { kind: 'filled', id: 'sheet-close', on: closeSheet })}</div></div></div>` : nothing}
    ${state.find ? html`<div class="scrim"><div class="dialog wide-dialog" role="dialog" aria-modal="true" aria-label="${tr('findAddress')}: ${state.find.name}">
      <div class="after" data-record=${state.find.id}></div>
      <div class="row end">${button(tr('close'), { kind: 'outlined', id: 'find-close', on: closeFind })}</div></div></div>` : nothing}
    ${state.stop ? html`<div class="scrim"><div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="stop-title">
      <h2 id="stop-title">${tx(state.stop.title)}</h2><p>${tx(state.stop.body)}</p><ul>${state.stop.facts.map((x) => html`<li>${tx(x)}</li>`)}</ul>
      <div class="row end">${button(tx(state.stop.keepLabel), { kind: 'outlined', id: 'stop-no', on: () => { state.stop = null; draw(); } })}${button(tx(state.stop.confirmLabel), { kind: 'danger', on: () => stopRun(state.stop.jobId) })}</div></div></div>` : nothing}
    ${q ? html`<div class="scrim"><div class="dialog ${q.bill ? 'wide-dialog' : ''}" role="alertdialog" aria-modal="true" aria-labelledby="ask-title">
      <h2 id="ask-title">${tx(q.title)}</h2><p>${tx(q.body)}</p>${billTable(q.bill)}
      ${!q.facts?.length ? nothing : q.facts.every((x) => typeof x === 'string') ? html`<pre tabindex="0">${q.facts.join('\n')}</pre>`
        : html`<ul class="asked" tabindex="0">${q.facts.map((x) => html`<li>${tx(x)}</li>`)}</ul>`}
      <div class="row end">${button(tr('cancel'), { kind: 'outlined', id: 'ask-no', on: () => answer(false) })}${button(tx(q.confirmLabel), { kind: 'filled', on: () => answer(true) })}</div></div></div>` : nothing}
    ${state.toast ? html`<div class="toast" role="status">${state.toast}</div>` : nothing}
    <div class="sr" aria-live="polite">${state.announce}</div>`;
}

/* ---------- frame ---------- */
const NAV = [['instances', 'dns', 'instances'], ['home', 'add_circle', 'newDeployment'], ['settings', 'settings', 'settings'], ['source', 'folder_zip', 'source'], ['personal', 'tune', 'personal'], ['meter', 'timelapse', 'meter'], ['questions', 'quiz', 'questions'], ['confusion', 'help', 'confusionName']];
const PAGE_OF = { instance: 'instances', remove: 'instances', missing: 'home', wizard: 'home' };

function page() {
  const [name, id] = route();
  if (sharedPath()) return html`<div class="companion shared-page" data-shared=${sharedPath()}></div>`;
  if (name === 'wizard' && state.wizard) return wizardScreen();
  if (name === 'missing') return missingScreen(state.targets?.find((t) => t.id === id));
  if (name === 'instances') return instancesScreen();
  if (name === 'instance') return detailScreen(id);
  if (name === 'remove') return removeScreen(id);
  if (name === 'settings') return settingsScreen();
  if (name === 'source') return sourceScreen();
  if (name === 'confusion') return confusionScreen();
  return targetScreen((target) => startWizard(target));
}

// New deployment goes back to a run that is still going, and starts afresh after one has ended.
function navigate(event, to) {
  if (to !== 'home') return;
  const w = state.wizard;
  if (w && w.jobId && !jobOf(w.jobId).end) { event.preventDefault(); location.hash = `#/wizard/${w.id}`; }
}

// The tabs: every page of the navigation, and one for each instance that was opened.
const tabOf = () => { const [name, id] = route(); if (sharedPath()) return ['questions', 'meter'].includes(name) ? name : 'personal'; return ['instance', 'remove'].includes(name) ? `instance/${id}` : NAV.some(([p]) => p === name) ? name : 'home'; };
const tabs = {
  pages: () => NAV.map(([p]) => p),
  title: (key) => (key === 'confusion' ? '🐤' : key.startsWith('instance/') ? state.instances.find((i) => i.id === key.slice(9))?.name ?? tr('instances') : tr(NAV.find(([p]) => p === key)[2])),
  exists: (key) => (key.startsWith('instance/') ? !state.instancesRead || state.instances.some((i) => i.id === key.slice(9)) : NAV.some(([p]) => p === key)),
  current: tabOf,
  open: (key) => { const w = state.wizard; location.hash = key === 'personal' ? '#/settings/appearance' : key === 'home' && w?.jobId && !jobOf(w.jobId).end ? `#/wizard/${w.id}` : `#/${key}`; },
};

function draw() {
  shared.keepTabs(tabs);
  const [name] = route();
  const current = sharedPath() ? (['questions', 'meter'].includes(name) ? name : 'personal') : NAV.some(([p]) => p === name) ? name : PAGE_OF[name] ?? 'home';
  const modal = !!(state.moment || state.ask || state.sheet || state.find || state.stop);
  const log = document.querySelector('pre.log');
  const follow = !log || log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  const commit = state.info.source?.commit;
  // Where this screen sits: the navigation order, then detail pages, then the steps of a deployment.
  const at = NAV.findIndex(([p]) => p === current);
  const steps = ['options', 'review', 'progress', 'result'];
  const stage = name === 'wizard' ? steps.indexOf(state.wizard?.stage) : -1;
  const place = [`${location.hash}|${stage}`, at + (PAGE_OF[name] ? 0.5 : 0) + (stage + 1) / 10];
  movingScreen(document.querySelector('#root'), place, () => render(html`
    <a class="skip" href="#main" @click=${(e) => { e.preventDefault(); document.querySelector('#main').focus(); }}>${tr('skip')}</a>
    <div class="frame ${shared.settings.effective().adhd.focus ? 'focus-mode' : ''}" data-behind ?inert=${modal}>
      <header class="titlebar">${shared.ownMark() ?? icon('rocket_launch', 19)}<span class="brand">${appName()}</span>${shared.clock()}${shared.topButtons()}</header>
      <div class="shell"><nav aria-label=${tr('mainNav')}>${NAV.map(([p, i, key]) => html`<a href="#/${p === 'personal' ? 'settings/appearance' : p}" aria-current=${current === p ? 'page' : 'false'} aria-label=${p === 'confusion' ? tr(key) : nothing} @click=${(e) => navigate(e, p)}>${p === 'confusion' ? html`<span aria-hidden="true" class="emoji">🐤</span>` : html`${icon(i)}<span>${tr(key)}</span>`}</a>`)}
        <div class="about wide"><p>${provenance()}</p>${commit && commit !== 'unknown' ? html`<p>${tr('source')} <code>${commit.slice(0, 12)}</code></p>` : nothing}</div></nav>
      <main id="main" tabindex="-1">${shared.tabRow()}${shared.aids(draw)}${page()}</main></div>
    </div>
    ${overlays()}${cleanCard()}`, document.querySelector('#root')));
  document.title = appName();
  const slot = document.querySelector('[data-shared]');
  if (slot) shared.showPage(slot, slot.dataset.shared);
  shared.mark();
  const after = document.querySelector('pre.log');
  if (after && follow) after.scrollTop = after.scrollHeight;
  mountPanel();
  mountAfter();
}
app.draw = draw;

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

function closeFind() {
  state.find = null;
  draw();
  loadInstances();
}

function stopRun(jobId) {
  state.stop = null;
  cancelJob(jobId);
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
      return startWizard(target, Object.fromEntries(Object.entries(state.wizard.values).filter(([name]) => keep.includes(name))));
    },
  });
}

addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || document.querySelector('.modal-host, .context-menu, .tour-card')) return;
  if (state.ask) return answer(false);
  if (state.moment) return closeMoment();
  if (state.stop) { state.stop = null; return draw(); }
  if (state.find) return closeFind();
  if (state.sheet) return closeSheet();
  if (state.menu) { const id = state.menu; state.menu = null; draw(); document.querySelector(`.menu-wrap > button[aria-label$=": ${state.instances.find((i) => i.id === id)?.name}"]`)?.focus(); }
});
// Web addresses open in the browser, never in this window.
addEventListener('click', (e) => {
  const link = e.composedPath().find((n) => n instanceof HTMLAnchorElement && /^https?:/.test(n.getAttribute('href') ?? ''));
  if (link && !e.defaultPrevented) { e.preventDefault(); open(link.href); }
});
addEventListener('pointerdown', (e) => { if (state.menu && !e.target.closest('.menu-wrap')) { state.menu = null; draw(); } });
for (const type of ['online', 'offline']) addEventListener(type, () => { state.online = navigator.onLine; draw(); });
addEventListener('hashchange', async () => {
  const [name, id] = route();
  state.menu = null;
  draw();
  focusHeading();
  if (name === 'instances') loadInstances();
  if (name === 'instance') {
    if (!state.instances.length) await loadInstances();
    else checkHealth(id);
    if (!state.logs[id]) loadLogs(id);
  }
  if (name === 'remove') openRemoval(id);
});
for (const query of ['(prefers-color-scheme: dark)', '(prefers-reduced-motion: reduce)']) matchMedia(query).addEventListener('change', () => api.chrome?.(applyTheme(state.settings)));

state.settings = await api.settingsGet();
startShared({ draw, go: app.go, targets: () => state.targets ?? [], start: startWizard, detect });
// A file dropped beside a path box would otherwise be opened in place of this page. This comes after
// the shared features, which take a wording file that is dropped anywhere.
for (const type of ['dragover', 'drop']) addEventListener(type, (e) => e.preventDefault());
api.chrome?.(applyTheme(state.settings));
dimSumSurprise();
checkCleanReminder();
setInterval(checkCleanReminder, 60_000);
state.info = await api.info();
if (route()[0] === 'instances') loadInstances();
draw();
detect();
