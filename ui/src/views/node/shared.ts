// Pieces every page in this folder uses: running actions, loading host output, and the toggle that
// shows the original text so nothing rad said is lost.
import { t } from '../../i18n';
import { cantonese, zh } from '../../cantonese';
import { nothing, TemplateResult } from 'lit';
import { load, refresh } from '../../load';
import { btn, disabledWhy, iconBtn } from '../../c';
import { card } from '../parts';
import { runBridge, BridgeOp, WHY_NO_BRIDGE, canAct } from '../../bridge';
import { toast, copy } from '../../ui';
import './demo';
import { html, say } from '../../words';

/** Redraws the page without dropping any loaded data. */
export const redraw = () => refresh('people:\u0000');
export const reload = (key: string) => refresh(`people:${key}`);

/** Runs one changing action, says how it went, and reloads the listed data. */
export async function act(op: BridgeOp, done: string, ...keys: string[]): Promise<boolean> {
  const r = await runBridge(op);
  toast(r.ok ? done : `That did not work: ${r.error || r.output}`, { tone: r.ok ? 'info' : 'error', timeout: r.ok ? 5000 : 10000 });
  if (r.ok) for (const k of keys) reload(k);
  return r.ok;
}

export function original(output: string): TemplateResult {
  if (!output.trim()) return html``;
  return html`<details class="original"><summary>Show the original text</summary><pre class="cli-output" tabindex="0">${output}</pre></details>`;
}

/** Output of one reading action, drawn by `view`, with loading, failure and no-host states. */
export function hostData(key: string, op: BridgeOp, view: (output: string) => TemplateResult): TemplateResult {
  if (!canAct()) return disabledWhy(WHY_NO_BRIDGE);
  return load(`people:${key}`, () => runBridge(op), (r) => r.ok
    ? html`${view(r.output)}${original(r.output)}`
    : html`<div role="alert" class="failed"><p>That did not work: ${r.error || 'the host gave no reason'}</p>${btn('Try again', () => reload(key), { kind: 'tonal', icon: 'refresh' })}</div>${original(r.output)}`);
}

export function panel(title: string, help: string, body: unknown, refreshKey?: string): TemplateResult {
  const refresh = cantonese() ? `重新整理${zh(title)}` : `Refresh ${title.toLowerCase()}`;
  title = zh(title);
  help = zh(help);
  return card(html`<div class="panel-head"><h2 class="md-typescale-title-large">${title}</h2>${refreshKey && canAct() ? iconBtn('refresh', refresh, () => reload(refreshKey)) : nothing}</div>
    ${help ? html`<p class="help">${help}</p>` : nothing}${body}`, 'people-panel');
}

/** A full value that can be read and copied. */
export function copyValue(value: string, label: string): TemplateResult {
  return html`<span class="copy-value"><code>${value}</code>${iconBtn('content_copy', say`Copy ${say(label)}`, () => copy(value, label))}</span>`;
}

/** Buttons that need the host say why when it is missing. The reason is shown once per group. */
export function whyNoHost(): TemplateResult {
  return canAct() ? html`` : disabledWhy(WHY_NO_BRIDGE);
}
