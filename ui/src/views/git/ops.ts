// Running git actions from the page: one way to change things, one way to read and show them.
import { TemplateResult } from 'lit';
import { load, refresh } from '../../load';
import { btn, textField } from '../../c';
import { runBridge, BridgeResult } from '../../bridge';
import { queue } from '../../records/queue';
import { dialog, record, sound, toast } from '../../ui';
import { html } from '../../words';

export type Op = Record<string, unknown> & { op: string };
export const send = (o: Op): Promise<BridgeResult> => runBridge(o as any);

/** Runs a changing action, reports the result and reloads every git view. */
export async function act(o: Op, done: string, name = done): Promise<boolean> {
  const dir = typeof o.dir === 'string' ? o.dir : '';
  return dir ? queue.hold(dir, name, () => change(o, done)) : change(o, done);
}
queue.setRunner((o, title) => change(o, title));

async function change(o: Op, done: string): Promise<boolean> {
  const r = await send(o);
  if (r.ok) { toast(done); sound('success'); record('git', o.op); }
  else { toast(`Git said: ${r.error ?? r.output}`, { tone: 'error', timeout: 12000 }); sound('error'); }
  // A failed merge or rebase can still have changed files, so reload either way.
  refresh('git:', true);
  return r.ok;
}

/** Loads the answer of a reading action, with its own failure panel carrying git's words. */
export function read<T>(key: string, o: Op, parse: (out: string) => T, view: (v: T) => TemplateResult): TemplateResult {
  return load(`git:${key}`, async () => {
    // Starting a job redraws the app, so wait until the drawing that asked for this has finished.
    await Promise.resolve();
    const r = await send(o);
    if (!r.ok) return { error: r.error ?? r.output ?? 'No answer.' };
    try { return { value: parse(r.output) }; } catch { return { error: 'The answer could not be read.' }; }
  }, (a: { value?: T; error?: string }) => a.error === undefined ? view(a.value as T) : html`<div class="git-failed" role="alert">
      <p><strong>Could not read this.</strong> <span>${a.error}</span></p>
      ${btn('Try again', () => refresh(`git:${key}`), { kind: 'tonal', icon: 'refresh' })}</div>`);
}

/** Asks for one line of text; null if the person cancels or leaves it empty. */
export async function ask(title: string, label: string, initial = ''): Promise<string | null> {
  let value = initial;
  const body = html`<div class="git-ask">${textField(label, initial, (v) => (value = v))}</div>`;
  const chosen = await dialog(title, body, [{ label: 'Cancel', value: 'cancel' }, { label: 'OK', value: 'ok', primary: true }]);
  return chosen === 'ok' ? value.trim() || null : null;
}
