// Updates, and the build that is on its way.
import { curious, CuriousState } from '../curious';
import { nothing, TemplateResult } from 'lit';
import { html } from '../words';
import { updates, checkForUpdates, downloadUpdate, restartToInstall, desktopUpdates } from '../records/update-state';
import { Build } from '../records/releases';
import { rendered } from '../records/rendered';
import { redraw } from '../records/redraw';
import { pageHeader, card } from './parts';
import { btn, progress, toggle } from '../c';
import { t, tf } from '../i18n';
import { formatTime, confirm } from '../ui';
import { settings } from '../settings';
import { jobs } from '../jobs';
import { queue } from '../records/queue';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
let polling = false;

export function buildPanel(b: Build): TemplateResult {
  const done = b.stages.filter((s) => s.state === 'done' || s.state === 'skipped').length;
  return html`<h2 class="md-typescale-title-large">${t('update.soon')}</h2>
    <p role="status"><span class="badge">${t(`build.${b.state}`)}</span> ${b.number ? tf('build.number', { number: b.number }) : nothing}</p>
    ${b.what ? html`<p>${t('build.contains')} <span data-user-text>${b.what}</span></p>` : nothing}
    ${b.started ? html`<p class="muted">${tf(b.ended ? 'build.took' : 'build.times', { started: formatTime(b.started), elapsed: mmss(b.elapsed ?? 0) })}${b.estimate ? ` ${tf('build.estimate', { time: mmss(b.estimate) })}` : ''}</p>` : nothing}
    ${b.stages.length ? html`<progress max=${b.stages.length} value=${done} aria-label=${tf('build.progress', { done, of: b.stages.length })}></progress>
      <p class="muted">${tf('build.progress', { done, of: b.stages.length })}</p>
      <ol class="stages">${b.stages.map((s) => html`<li class=${s.state}><span>${s.name}</span><span class="badge">${t(`build.stage.${s.state}`)}</span><span class="muted">${s.seconds === undefined ? '' : mmss(s.seconds)}</span></li>`)}</ol>` : nothing}
    ${b.stages.length && !b.ended ? curious(() => ({ job: 'Building the host image', state: 'running', started: b.started, done, total: b.stages.length, unit: 'stages',
      stages: b.stages.map((s) => ({ stage: s.name, state: (s.state === 'running' || s.state === 'done' || s.state === 'failed' || s.state === 'skipped' ? s.state : 'waiting') as CuriousState })) }), true) : nothing}
    ${b.url ? html`<p><a href=${b.url} target="_blank" rel="noreferrer">${t('build.open')}</a></p><p class="help">${t('build.noLog')}</p>` : nothing}`;
}

/** Restarting while work is running or waiting asks first. */
async function restart() {
  const busy = jobs.running().length + queue.all().length;
  if (busy && !(await confirm(t('updates.restart'), tf('updates.busy', { count: busy })))) return;
  await restartToInstall();
}

export function updatesView() {
  if (updates.phase === 'idle' && !polling) { polling = true; void checkForUpdates(); }
  const l = updates.latest;
  const desktop = !!desktopUpdates();
  return html`${pageHeader(t('nav.updates'), tf('updates.about', { version: updates.version }),
    btn(t('updates.check'), () => void checkForUpdates(), { kind: 'tonal', icon: 'refresh', disabled: updates.phase === 'checking' || updates.phase === 'downloading', why: t('updates.phase.checking') }))}
    <div class="records-layout"><div>
      ${card(html`<p role="status"><strong>${t(`updates.phase.${updates.phase}`)}</strong> ${updates.error ? html`<span>${updates.error === 'rate' ? t('updates.rate') : updates.error}</span>` : nothing}</p>
        ${updates.checked ? html`<p class="muted">${tf('updates.checked', { time: formatTime(updates.checked) })}</p>` : nothing}
        ${updates.phase === 'downloading' ? html`${progress()}${curious(() => ({ job: 'Downloading an update', state: 'running', stages: [] }))}${btn(t('action.cancel'), () => void desktopUpdates()?.cancel(), { kind: 'text' })}` : nothing}
        ${l && updates.phase !== 'current' ? html`<h2 class="md-typescale-title-large">${l.version}</h2>
          <dl class="facts"><dt>${t('updates.date')}</dt><dd>${l.date}</dd><dt>${t('updates.size')}</dt><dd>${Math.round(l.size / 1048576)} MB</dd></dl>
          <p class="help">${t('updates.unsigned')}</p>
          <div class="row">${updates.phase === 'ready' ? html`${btn(t('updates.restart'), () => void restart(), { icon: 'restart_alt', important: true })}${btn(t('updates.later'), () => { updates.dismissed = l.version; redraw(); }, { kind: 'text' })}`
            : updates.canInstall && updates.phase !== 'downloading' ? btn(t('updates.download'), () => void downloadUpdate(), { icon: 'download' }) : nothing}
            <a href=${l.url} target="_blank" rel="noreferrer">${t('updates.page')}</a></div>
          <div data-user-text>${rendered(l.notes, { label: t('rendered.release'), base: l.url })}</div>` : nothing}`)}
      ${updates.build && updates.build.state !== 'none' ? card(buildPanel(updates.build)) : nothing}
      ${updates.all.length ? card(html`<h2 class="md-typescale-title-large">${t('updates.published')}</h2><ul class="link-list">${updates.all.slice(0, 10).map((r) => html`<li data-m="release:${r.version}"><a href=${r.url} target="_blank" rel="noreferrer">${r.version}</a><span class="muted">${r.date}</span></li>`)}</ul>`) : nothing}
    </div><aside>${card(html`
      ${desktop ? toggle(t('set.autoUpdate'), settings.get().autoUpdate, (v) => { settings.set({ autoUpdate: v }); redraw(); }, t('set.autoUpdate.help')) : nothing}
      <p class="help">${!desktop ? t('updates.web') : updates.canInstall ? t('updates.how') : updates.why ?? t('updates.portable')}</p>`)}</aside></div>`;
}

/** The line under the tabs when an update is downloaded and waiting for the person. */
export function updateBanner() {
  const l = updates.latest;
  if (updates.phase !== 'ready' || !l || updates.dismissed === l.version) return nothing;
  return html`<div class="demo-banner update-banner" role="status"><span>${tf('updates.banner', { version: l.version })} ${t('updates.unsigned')}</span>
    <a href="#/updates">${t('updates.notes')}</a>
    <button type="button" class="plain-btn" @click=${() => void restart()}>${t('updates.restart')}</button>
    <button type="button" class="plain-btn" @click=${() => { updates.dismissed = l.version; redraw(); }}>${t('updates.later')}</button></div>`;
}
