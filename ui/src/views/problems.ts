// The private problem log: off until the person turns it on.
import { nothing } from 'lit';
import { html } from '../words';
import { jobs } from '../jobs';
import { problems, desktopProblems, refreshProblems, diagnosticsFrom } from '../records/problem-state';
import { redraw } from '../records/redraw';
import { pageHeader, card, empty } from './parts';
import { btn, textField, toggle } from '../c';
import { t, tf } from '../i18n';
import { confirm, copy } from '../ui';

let repo = '';
let asked = false;

async function run(work: () => Promise<{ ok: boolean; error?: string } | void>) {
  problems.error = undefined;
  const r = await work();
  if (r && !r.ok) problems.error = r.error;
  await refreshProblems();
  redraw();
}

export function problemsView() {
  const d = desktopProblems();
  if (d && !asked) { asked = true; void refreshProblems(); }
  const s = problems.status;
  const preview = diagnosticsFrom(jobs.all());
  return html`${pageHeader(t('nav.problems'), t('problems.about'))}
    ${d ? nothing : card(html`<p role="status">${t('problems.web')}</p>`)}
    <div class="grid">
    ${d && s ? card(html`<h2 class="md-typescale-title-large">${t('problems.account')}</h2>
      <p role="status">${s.signedIn ? tf('problems.signedIn', { login: s.login ?? '' }) : t('problems.signedOut')}</p>
      ${s.signingIn ? html`<p>${t('problems.code')} <code class="device-code">${s.signingIn.code}</code></p>
        <div class="row">${btn(t('action.copy'), () => void copy(s.signingIn!.code, t('problems.code')), { kind: 'tonal' })}<a href=${s.signingIn.url} target="_blank" rel="noreferrer">${s.signingIn.url}</a>${btn(t('action.cancel'), () => void run(() => d.cancelSignIn()), { kind: 'text' })}</div>`
        : s.signedIn ? nothing : btn(t('problems.signIn'), () => { void run(() => d.signIn()); setTimeout(() => void refreshProblems(), 3000); }, { icon: 'login' })}
      ${s.signedIn ? html`<h2 class="md-typescale-title-large">${t('problems.repo')}</h2>
        <p>${s.repo ? tf('problems.repoSet', { repo: s.repo }) : t('problems.repoNone')}</p>
        <div class="row">${textField(t('problems.repoName'), repo, (v) => { repo = v.trim(); redraw(); }, { placeholder: 'problem-log' })}
          ${btn(t('problems.create'), () => void run(() => d.setRepo(repo, true)), { kind: 'tonal', disabled: !repo, why: t('problems.repoName') })}
          ${btn(t('problems.use'), () => void run(() => d.setRepo(repo, false)), { kind: 'text', disabled: !repo, why: t('problems.repoName') })}</div>
        ${toggle(t('problems.enable'), s.enabled, (v) => void run(() => d.setEnabled(v)), t('problems.enable.help'))}` : nothing}
      ${s.paused ? html`<p class="regex-error" role="alert">${t('problems.paused')} ${s.paused}</p>` : nothing}
      ${problems.error ? html`<p class="regex-error" role="alert">${problems.error}</p>` : nothing}
      <p class="muted">${tf('problems.queued', { count: s.queued })}${s.lastSent ? ` ${tf('problems.lastSent', { time: s.lastSent })}` : ''}</p>
      <div class="row">${btn(t('problems.send'), () => void run(() => d.send()), { kind: 'tonal', disabled: !s.enabled || !s.queued, why: t('problems.nothing') })}
        ${btn(t('problems.clear'), async () => { if (await confirm(t('problems.clear'), t('problems.clear.body'), t('problems.clear'))) await run(() => d.clear()); }, { kind: 'text', disabled: !s.queued, why: t('problems.nothing') })}</div>`) : nothing}
    ${card(html`<h2 class="md-typescale-title-large">${t('problems.preview')}</h2><p class="help">${t('problems.preview.help')}</p>
      ${preview.length ? html`<pre class="export-preview" tabindex="0">${JSON.stringify(preview, null, 2)}</pre>` : empty(t('problems.none'), 'sentiment_satisfied')}`)}
    </div>`;
}
