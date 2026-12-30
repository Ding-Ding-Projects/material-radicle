// Settings, included source and the "what is going on" page.
import { html, nothing } from 'lit';
import { badgeOf, lookOf, stepName } from '../format.mjs';
import { applyTheme } from '../theme.mjs';
import { api, state, draw, go, tr, tx, icon, badge, button, dropBox, facts, head, screen, spacer, safely, open, stamp, toggle, select, titleOf } from '../common.mjs';
import { detect } from './target.mjs';
import { startWizard } from './wizard.mjs';

/** Set by shared.mjs: passes a saved setting on to the shared parts. */
export const onSaved = { run: () => {} };

export async function saveSettings(patch) {
  await safely(async () => {
    await api.settingsSet(patch);
    state.settings = await api.settingsGet();
    onSaved.run();
    const chrome = applyTheme(state.settings);
    api.chrome?.(chrome);
    draw();
  });
}

export function settingsScreen() {
  const s = state.settings;
  const from = (key) => html`<span class="muted block">${(s.fromFile ?? []).includes(key) ? tr('fromFile') : `${tr('fromDefault')} ${String(s.defaults?.[key] ?? '') || tr('empty')}`}</span>`;
  const why = (key) => html`<details class="why"><summary>${tr('whatThisDoes')}</summary><p>${tr(`why_${key}`)}</p>${from(key)}</details>`;
  const choose = (key, label, options) => html`<div>${select(tr(label), options, s[key], (v) => saveSettings({ [key]: /^\d+$/.test(v) ? Number(v) : v }))}${why(key)}</div>`;
  const flip = (key, label, help) => html`<div>${toggle(tr(label), help ? tr(help) : '', s[key], (on) => saveSettings({ [key]: on }))}${why(key)}</div>`;
  const hours = Array.from({ length: 24 }, (_, h) => [h, `${String(h).padStart(2, '0')}:00`]);
  return screen({
    top: head(tr('settings'), tr('savesAsYouGo')),
    body: html`<div class="settings">
      <section><h2>${tr('look')}</h2><div class="fields">
        ${choose('language', 'language', [['en', 'English'], ['zh-HK', '繁體中文（香港）'], ['both', 'English · 繁體中文（香港）']])}
        ${choose('look', 'lookLabel', [['modern', tr('lookModern')], ['plain', tr('lookPlain')]])}
        ${choose('theme', 'theme', [['system', tr('system')], ['light', tr('light')], ['dark', tr('dark')]])}
        ${choose('motion', 'motion', [['system', tr('system')], ['full', tr('motionFull')], ['reduced', tr('motionReduced')]])}</div></section>
      <section><h2>${tr('newDeployments')}</h2><div class="fields">
        ${choose('reach', 'whoOpens', [['lan', tr('reachShortLan')], ['local', tr('reachShortLocal')]])}
        ${choose('imageSource', 'image', [['published', tr('publishedImage')], ['build', tr('builtImage')]])}</div></section>
      <section><h2>${tr('whenDone')}</h2>${choose('moments', 'moments', [['window', tr('momentsWindow')], ['notification', tr('momentsNotification')]])}
        ${flip('openOwner', 'openOwner', 'openOwnerHelp')}${flip('autoUpdateHosts', 'autoUpdateHosts', 'autoUpdateHostsHelp')}${flip('sound', 'sound')}</section>
      <section><h2>${tr('downloads')}</h2><div class="field"><label for="folder">${tr('folder')}</label><div class="row nowrap"><input id="folder" readonly .value=${s.downloads}>
        ${button(tr('browse'), { kind: 'outlined', on: () => safely(async () => { const path = await api.pick('folder'); if (path) await saveSettings({ downloads: path }); }) })}</div>${dropBox('folder', 'folder', (path) => saveSettings({ downloads: path }))}</div>${why('downloads')}</section>
      <section><div class="row"><h2 class="grow">${tr('tools')}</h2>${button(tr('checkAgain'), { kind: 'text', icon: 'refresh', on: detect })}</div>
        ${state.targets === null ? html`<p role="status">${tr('checking')}</p>` : html`<div class="box">${state.targets.map((t) => { const [key, tone, name] = badgeOf(t); return html`<div class="line">${icon(lookOf(t).icon)}<span class="grow"><strong>${tx(t.title)}</strong><span class="muted block">${tx(t.why)}</span></span>${badge(typeof key === 'string' ? tr(key) : tx(key), tone, name)}</div>`; })}</div>`}</section>
      <section><h2>${tr('thisApp')}</h2>
        <div class="field"><label for="display-name">${tr('displayName')}</label><div class="row nowrap"><input id="display-name" maxlength="60" placeholder=${tr('app')} .value=${s.displayName} @change=${(e) => saveSettings({ displayName: e.target.value })}>
          ${button(tr('resetName'), { kind: 'text', off: !s.displayName && ['The app already has its own name.', '程式已經用緊自己個名。'], on: () => saveSettings({ displayName: '' }) })}</div></div>${why('displayName')}
        ${flip('cleanReminder', 'cleanReminder')}
        <div class="fields">${choose('quietFrom', 'quietFrom', hours)}${choose('quietTo', 'quietTo', hours)}</div>
        ${flip('dimSum', 'dimSum', 'dimSumHelp')}</section></div>`,
  });
}

const FOLDERS = [['ui/', 'folderUi'], ['server/', 'folderServer'], ['docker/', 'folderDocker'], ['appliance/', 'folderAppliance'], ['desktop/', 'folderDesktop'], ['deployer/', 'folderDeployer'], ['LICENSE', 'MIT']];

export function sourceScreen() {
  const source = state.info.source;
  const known = source && source.commit !== 'unknown';
  const verify = () => safely(async () => { state.verify = { ...(await api.verifySource()), at: Date.now() }; draw(); });
  const size = source?.bytes ? `${(source.bytes / 1048576).toFixed(1)} MB` : '';
  return screen({
    top: head(tr('source'), tr('sourceIntro')),
    body: html`${!source ? html`<div class="note warn">${icon('warning')}<span class="grow">${tr('noSource')}</span></div>` : html`
      <div class="note ${state.verify ? (state.verify.ok ? 'ok' : 'bad') : 'info'}" role="status">${icon(state.verify?.ok ? 'verified' : state.verify ? 'error' : 'shield')}
        <span class="grow">${state.verify ? (state.verify.ok ? tr('verifiedAt', new Date(state.verify.at).toLocaleTimeString('en-CA', { hour12: false })) : tx(state.verify.message)) : tr('notCheckedYet')}</span>
        ${button(tr(state.verify ? 'checkAgain' : 'verify'), { kind: 'text', on: verify })}</div>`}
      ${source?.modified ? html`<div class="note warn">${icon('warning')}<span class="grow">${tr('uncommitted')}</span></div>` : nothing}
      ${source && !known ? html`<p>${tr('unknownCommit')}</p>` : nothing}
      ${source ? html`<section><h2>${tr('youCanDo')}</h2><div class="row"><p class="wide-text"><strong>${tr('buildYourself')}</strong> ${tr('buildYourselfHelp')}</p>
        ${button(tr('deployFromSource'), { kind: 'filled', on: () => startWizard('docker-local', { imageSource: 'build' }) })}</div></section>
        <section><h2>${tr('inside')}</h2><div class="box">${FOLDERS.map(([name, key]) => html`<div class="line">${icon(name.endsWith('/') ? 'folder' : 'description')}<code class="folder">${name}</code><span class="muted">${key === 'MIT' ? 'MIT' : tr(key)}</span></div>`)}</div></section>` : nothing}`,
    side: html`<section><h2>${tr('thisCopy')}</h2>${facts([[tr('appVersion'), state.info.version ?? '?'],
      source ? [tr('commit'), html`<code>${known ? source.commit.slice(0, 12) : tr('unknown')}</code>`] : null,
      source?.committed ? [tr('date'), stamp(source.committed)] : null, size ? [tr('size'), size] : null,
      source ? [tr('checksum'), html`<code>${source.sha256}</code>`] : null, [tr('licence'), 'MIT']])}</section>
      <section><h2>${tr('online')}</h2>${button(tr('openRepo'), { kind: 'text', icon: 'open_in_new', on: () => open(`https://github.com/Ding-Ding-Projects/material-radicle${known ? `/commit/${source.commit}` : ''}`) })}</section>`,
  });
}

// What the app is doing right now and what it did, so nobody has to wonder.
export function confusionScreen() {
  const jobs = [...state.jobs.entries()].map(([id, j]) => ({ ...j, id }));
  return screen({
    top: head('🐤', tr('confusionIntro')),
    body: jobs.length ? jobs.reverse().map((j) => html`<section class="box card"><h2>${j.action ? tr(j.action === 'logs' ? 'logs' : j.action) : tr('deploy')}${j.target ? ` · ${titleOf(j.target)}` : ''}</h2>
      <p class="muted">${tr(j.end ? 'confusionDone' : 'confusionRunning')}</p>
      ${j.steps.size ? html`<ul>${[...j.steps.entries()].map(([k, st]) => html`<li>${tx(stepName(k, st))}: ${tr(st.state)}</li>`)}</ul>` : nothing}
      ${j.lines.length ? html`<pre tabindex="0">${j.lines.slice(-40).join('\n')}</pre>` : nothing}</section>`)
      : html`<div class="box card"><p>${tr('confusionNothing')}</p></div>`,
  });
}
