// The confused-duckling tab: one page that answers "what is the app doing right now?".
import { nothing } from 'lit';
import { jobs, Job } from '../jobs';
import { pageHeader, card, empty } from './parts';
import { t, tf } from '../i18n';
import { progress } from '../c';
import { formatTime } from '../ui';
import { queueList } from '../records/queue-view';
import { queue } from '../records/queue';
import { html, jobName } from '../words';
import { zh } from '../cantonese';
import { quickAddress } from './quick';

const time = (ms: number) => formatTime(ms, { date: false, seconds: true });

function jobRow(j: Job) {
  return html`<li class="job ${j.state}"><strong>${zh(j.kind)}: <span data-user-text>${jobName(j.title)}</span></strong>
    ${j.waitsOn ? html`<span class="muted">${tf('queue.after', { name: j.waitsOn })}</span>` : nothing}
    ${j.state === 'running' ? progress() : nothing}
    <ol class="job-steps">${j.steps.map((s) => html`<li>${zh(s.label)} <time>${time(s.at)}</time></li>`)}</ol>
    ${j.error ? html`<p class="plain-words">${t('confusion.wrong')} ${j.error} <a href="#/problems">${t('confusion.log')}</a></p>` : nothing}</li>`;
}

export function confusionView() {
  const running = jobs.running();
  const failed = jobs.failed();
  const calm = !running.length && !failed.length && !queue.all().length;
  return html`${pageHeader(t('confusion.title'), t('confusion.about'))}
  ${calm ? card(empty(t('confusion.calm'), 'sentiment_satisfied')) : nothing}
  <div class="grid">
    ${card(html`<h2 class="md-typescale-title-large">${tf('confusion.running', { count: running.length })}</h2>${running.length ? html`<ul class="jobs">${running.map(jobRow)}</ul>` : html`<p>${t('confusion.none')}</p>`}`)}
    ${card(html`<h2 class="md-typescale-title-large">${tf('confusion.waiting', { count: queue.all().length })}</h2>${queueList()}`)}
    ${card(html`<h2 class="md-typescale-title-large">${tf('confusion.problems', { count: failed.length })}</h2>${failed.length ? html`<ul class="jobs">${failed.map(jobRow)}</ul>` : html`<p>${t('confusion.none')}</p>`}`)}
    ${card(html`<h2 class="md-typescale-title-large">${t('confusion.help')}</h2><dl class="faq">
      <dt>${t('confusion.q.node')}</dt><dd>${t('confusion.a.node')}${quickAddress()}</dd>
      <dt>${t('confusion.q.grey')}</dt><dd>${t('confusion.a.grey')}</dd>
      <dt>${t('confusion.q.missing')}</dt><dd>${t('confusion.a.missing')} <a href="#/explore">${t('confusion.a.missing.go')}</a></dd>
    </dl><p><a href="#/questions">${t('nav.questions')}</a> · <a href="#/help">${t('nav.help')}</a></p>`)}
    ${card(html`<h2 class="md-typescale-title-large">${t('confusion.done')}</h2>${jobs.done().length ? html`<ul class="jobs compact">${jobs.done().slice(0, 10).map((j) => html`<li>${zh(j.kind)}: <span data-user-text>${jobName(j.title)}</span> <span class="muted">${j.ended ? j.ended - j.started : 0} ms</span></li>`)}</ul>` : html`<p>${t('confusion.none')}</p>`}`)}
  </div>`;
}
