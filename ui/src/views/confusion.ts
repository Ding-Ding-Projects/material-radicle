// The confusion tab: one page that answers "what is the app doing right now?".
import { nothing } from 'lit';
import { jobs, Job } from '../jobs';
import { pageHeader, card, empty } from './parts';
import { t } from '../i18n';
import { formatTime } from '../ui';
import { html, jobName } from '../words';
import { quickAddress } from './quick';

const time = (ms: number) => formatTime(ms, { date: false, seconds: true });

function jobRow(j: Job) {
  return html`<li class="job ${j.state}"><strong>${j.kind}: <span data-user-text>${jobName(j.title)}</span></strong>
    ${j.waitsOn ? html`<span class="muted">waits on ${j.waitsOn}</span>` : nothing}
    <ol class="job-steps">${j.steps.map((s) => html`<li>${s.label} <time>${time(s.at)}</time></li>`)}</ol>
    ${j.error ? html`<p class="plain-words">What went wrong: ${j.error}</p>` : nothing}</li>`;
}

export function confusionView() {
  const running = jobs.running();
  const queued = jobs.queued();
  const failed = jobs.failed();
  return html`${pageHeader(t('confusion.title'), 'Running work, what is waiting, and recent problems in plain words.')}
  <div class="grid">
    ${card(html`<h2 class="md-typescale-title-large">Running now (${running.length})</h2>${running.length ? html`<ul class="jobs">${running.map(jobRow)}</ul>` : html`<p>Nothing is running.</p>`}`)}
    ${card(html`<h2 class="md-typescale-title-large">Waiting (${queued.length})</h2>${queued.length ? html`<ul class="jobs">${queued.map(jobRow)}</ul>` : html`<p>Nothing is waiting.</p>`}`)}
    ${card(html`<h2 class="md-typescale-title-large">Recent problems (${failed.length})</h2>${failed.length ? html`<ul class="jobs">${failed.map(jobRow)}</ul>` : empty('No problems so far.', 'sentiment_satisfied')}`)}
    ${card(html`<h2 class="md-typescale-title-large">Quick help</h2><dl class="faq">
      <dt>Every page says it cannot reach the node.</dt><dd>Check the address below, the same one as in Settings, Connection. For a local node, start it with <code>rad node start</code> and <code>radicle-httpd</code>.${quickAddress()}</dd>
      <dt>Buttons to comment or open issues are grey.</dt><dd>They need a Radicle identity on the machine. The desktop app and the Docker host provide one.</dd>
      <dt>A repository is missing.</dt><dd>Your node only shows what it seeds. Seed it with <code>rad seed &lt;id&gt;</code>.</dd>
    </dl>`)}
    ${card(html`<h2 class="md-typescale-title-large">Finished recently</h2>${jobs.done().length ? html`<ul class="jobs compact">${jobs.done().slice(0, 10).map((j) => html`<li>${j.kind}: <span data-user-text>${jobName(j.title)}</span> <span class="muted">${j.ended ? j.ended - j.started : 0} ms</span></li>`)}</ul>` : html`<p>Nothing yet.</p>`}`)}
  </div>`;
}
