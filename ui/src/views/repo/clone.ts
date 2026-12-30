// Clone: really makes a working copy on the host (rad checkout), with progress, then opens it.
// The command stays available to copy for people who want it.
import { curious } from '../../curious';
import { runBridge, canAct } from '../../bridge';
import { toast, sound } from '../../ui';
import { html, say } from '../../words';

const running = new Set<string>();
export const isCloning = (rid: string) => running.has(rid);

/** Clones `rid` into a working copy on the host and opens its page. */
export async function cloneHere(rid: string, name: string, update: () => void): Promise<void> {
  if (!canAct() || running.has(rid)) return;
  running.add(rid); update();
  toast(say(`Making a working copy of ${name}…`));
  const r = await runBridge({ op: 'git-checkout-rid', rid } as never);
  running.delete(rid); update();
  if (!r.ok && !/already exists/i.test(`${r.error ?? ''}${r.output}`)) { toast(r.error ?? say('That did not work.'), { tone: 'error' }); return; }
  const list = await runBridge({ op: 'git-workspaces' } as never);
  let dir = '';
  try { dir = (JSON.parse(list.output) as { name: string; rid: string }[]).find((w) => w.rid === rid)?.name ?? ''; } catch { /* none */ }
  sound('success');
  toast(say(`${name} is ready to work on.`));
  location.hash = dir ? `#/git/${encodeURIComponent(dir)}` : '#/git';
}

export const cloningNote = (rid: string) => running.has(rid) ? html`<div class="steps-run"><div class="steps-bar moving" role="progressbar" aria-label=${say('Making a working copy')}><i style="width:10%"></i></div><p class="steps-status">${say('Making a working copy: fetching it from the network…')}</p>${curious(() => ({ job: 'Making a working copy', state: 'running', stages: [{ stage: 'Fetching from the network', state: 'running' }] }))}</div>` : html``;
