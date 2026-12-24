// Pushing with its progress in the dialog, and ways back beside the failure.
import { nothing } from 'lit';
import { html } from '../words';
import { openModal } from '../modal';
import { btn, progress, toggle } from '../c';
import { t, tf } from '../i18n';
import { copy, record, sound } from '../ui';
import { runBridge } from '../bridge';
import { refresh } from '../load';
import { go } from '../router';
import { queue } from './queue';

export const isSignInError = (text: string) => /auth|permission denied|passphrase|identity|403|401|could not read (username|password)/i.test(text);

/** A note for a coding assistant that names what failed and rules out anything destructive. */
export function handOff(dir: string, remote: string, branch: string, error: string): string {
  return [`A push failed in the working copy "${dir}".`, `Remote: ${remote}`, `Branch: ${branch || 'unknown'}`, `Git said: ${error.replace(/(\/\/)[^/@\s]+@/g, '$1***@')}`, '',
    'Fix the cause and push this same branch again.', 'Do not force push. Do not rewrite or drop any commit. Do not switch to another branch.'].join('\n');
}

export function pushDialog(dir: string, remote = 'rad'): void {
  let running = false, fetchFirst = false, failed = '', branch = '', done = false;
  const steps: string[] = [];
  const m = openModal(() => html`<h2 class="md-typescale-headline-small">${t('push.title')}</h2>
    <p>${tf('push.body', { dir, remote })}</p>
    ${toggle(t('push.fetchFirst'), fetchFirst, (v) => { fetchFirst = v; m.redraw(); }, t('push.fetchFirst.help'))}
    ${running ? progress() : nothing}
    <ol class="job-steps" role="status">${steps.map((s) => html`<li>${s}</li>`)}</ol>
    ${failed ? html`<div class="push-failed" role="alert"><p><strong>${t('push.failed')}</strong> ${failed}</p>
      <div class="row">${btn(t('push.pull'), () => void run(true), { kind: 'tonal', icon: 'download' })}
        ${btn(t('push.recover'), () => { m.close(); go('git', encodeURIComponent(dir), 'recover'); }, { kind: 'text', icon: 'restore' })}
        ${isSignInError(failed) ? btn(t('push.signIn'), () => { m.close(); go('signin'); }, { kind: 'text', icon: 'key' }) : nothing}
        ${btn(t('push.handOff'), () => void copy(handOff(dir, remote, branch, failed), t('push.handOff')), { kind: 'text', icon: 'content_copy' })}</div></div>` : nothing}
    <div class="row">${btn(done || failed ? t('action.close') : t('action.cancel'), () => m.close(), { kind: 'text' })}
      ${done ? nothing : btn(failed ? t('push.again') : t('push.go'), () => void run(false), { icon: 'upload', disabled: running, why: t('push.running') })}</div>`, { label: t('push.title') });

  async function run(rebase: boolean): Promise<void> {
    // The button is disabled while this runs; this stops a second start from any other route.
    if (running) return;
    running = true; failed = ''; steps.length = 0;
    await queue.hold(dir, t('push.title'), async () => {
      const step = async (label: string, op: Record<string, unknown>) => {
        steps.push(label); m.redraw();
        const r = await runBridge(op as any);
        if (!r.ok) failed = r.error ?? r.output;
        return r;
      };
      const status = await runBridge({ op: 'git-status', dir } as any);
      branch = /^# branch\.head (.+)$/m.exec(status.output)?.[1] ?? '';
      if (rebase && !(await step(t('push.step.pull'), { op: 'git-pull', dir, mode: 'rebase' })).ok) return false;
      if (!rebase && fetchFirst && !(await step(t('push.step.fetch'), { op: 'git-fetch', dir })).ok) return false;
      if (!(await step(tf('push.step.push', { remote }), { op: 'git-push', dir, remote })).ok) return false;
      steps.push(t('push.step.done'));
      return (done = true);
    });
    running = false;
    sound(done ? 'success' : 'error');
    if (done) record('git', `git-push ${dir}`);
    refresh('git:');
    m.redraw();
  }
}
