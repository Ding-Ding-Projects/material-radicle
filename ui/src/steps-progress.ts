// A progress card for long actions made of real steps: each step named, the bar filled by finished
// steps only (a running step is shown moving, never as a made-up percentage), time elapsed, the
// live detail of the running step, a time limit with a clear message, retry and cancel.
import { curious, CuriousState } from './curious';
import { appText } from './cantonese';
import { nothing, TemplateResult } from 'lit';
import { btn, icon, plain } from './c';
import { html } from './words';
import { bi } from './views/github/l';

export type StepState = 'wait' | 'run' | 'done' | 'warn' | 'fail' | 'skip';
export interface Step { label: string; state: StepState; detail?: string; background?: boolean }
export interface Run {
  title: string;
  steps: Step[];
  started: number;
  ended?: number;
  limitMs: number;
  cancelled?: boolean;
}

const ICON: Record<StepState, string> = { wait: 'radio_button_unchecked', run: 'progress_activity', done: 'check_circle', warn: 'warning', fail: 'error', skip: 'remove_circle_outline' };

const STATE: Record<StepState, CuriousState> = { wait: 'waiting', run: 'running', done: 'done', warn: 'done', fail: 'failed', skip: 'skipped' };

export function newRun(title: string, labels: (string | { label: string; background?: boolean })[], limitMs = 180_000): Run {
  return { title, started: Date.now(), limitMs, steps: labels.map((l) => (typeof l === 'string' ? { label: l, state: 'wait' } : { label: l.label, background: l.background, state: 'wait' })) };
}

const secs = (ms: number): string => {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
};

/** Runs one step through `work`, failing it when it takes longer than the run's time limit. */
export async function step<T>(run: Run, i: number, work: () => Promise<T>, update: () => void): Promise<T> {
  run.steps[i].state = 'run'; run.steps[i].detail = undefined; update();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(bi(`No answer after ${secs(run.limitMs)}. Nothing was lost: choose Try again.`, `等咗 ${secs(run.limitMs)} 都冇回應。冇嘢唔見咗，撳「再試」。`))), run.limitMs); });
  try { return await Promise.race([work(), limit]); } finally { clearTimeout(timer); }
}

let ticking: ReturnType<typeof setInterval> | undefined;
/** Redraws once a second while a run is going, so the elapsed time moves. */
export function tick(run: Run | null, update: () => void): void {
  const going = run && !run.ended && !run.cancelled;
  if (going && !ticking) ticking = setInterval(update, 1000);
  if (!going && ticking) { clearInterval(ticking); ticking = undefined; }
}

export function runCard(run: Run, actions: { retry?: () => void; cancel?: () => void; extra?: TemplateResult }): TemplateResult {
  const total = run.steps.filter((s) => s.state !== 'skip').length;
  const done = run.steps.filter((s) => s.state === 'done' || s.state === 'warn').length;
  const running = run.steps.find((s) => s.state === 'run');
  const failed = run.steps.find((s) => s.state === 'fail');
  const pct = total ? Math.round((done / total) * 100) : 100;
  const elapsed = (run.ended ?? Date.now()) - run.started;
  const status = failed ? bi('Stopped', '停咗') : run.cancelled ? bi('Cancelled', '取消咗') : run.ended ? bi('Finished', '完成') : running ? running.label : bi('Starting', '開始緊');
  return html`<section class="steps-run ${failed ? 'is-failed' : ''}" aria-live="polite">
    <div class="steps-head"><h2 class="md-typescale-title-large">${run.title}</h2><span class="steps-time">${icon('schedule')}${secs(elapsed)}</span></div>
    ${plain() ? html`<progress max="100" .value=${pct} aria-label=${status}></progress>` : html`<div class="steps-bar ${running ? 'moving' : ''}" role="progressbar" aria-label=${status} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${pct}><i style="width:${pct}%"></i></div>`}
    <p class="steps-status">${status} · ${bi(`${done} of ${total} steps`, `${total} 步做咗 ${done} 步`)}</p>
    <ol class="steps-list">${run.steps.map((s) => html`<li class="s-${s.state}">${plain() ? html`<span>[${s.state === 'done' ? 'done' : s.state === 'run' ? 'working' : s.state === 'fail' ? 'stopped' : s.state === 'warn' ? 'warning' : 'waiting'}]</span> ` : icon(ICON[s.state])}<span><strong>${s.label}</strong>${s.background && s.state === 'run' ? html` <em>${bi('in the background, you can carry on', '喺背後做緊，你可以繼續')}</em>` : nothing}${s.detail ? html`<small>${s.detail}</small>` : nothing}</span></li>`)}</ol>
    ${run.ended ? nothing : curious(() => ({ job: 'Making a repository', state: run.cancelled ? 'cancelled' : failed ? 'failed' : 'running', started: run.started, ended: run.ended, done, total, unit: 'steps',
      stages: run.steps.map((s, i) => ({ stage: appText(s.label) ? s.label : `Step ${i + 1}`, state: STATE[s.state] })) }))}
    <div class="row">${failed && actions.retry ? btn(bi('Try again', '再試'), actions.retry, { icon: 'refresh', important: true }) : nothing}
      ${!run.ended && !run.cancelled && actions.cancel ? btn(bi('Cancel', '取消'), actions.cancel, { kind: 'text' }) : nothing}${actions.extra ?? nothing}</div></section>`;
}
