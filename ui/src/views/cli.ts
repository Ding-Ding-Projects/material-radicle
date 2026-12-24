// A panel that runs one read-only rad command on the host and shows its output.
import { zh } from '../cantonese';
import { load, refresh } from '../load';
import { btn, disabledWhy } from '../c';
import { card } from './parts';
import { runBridge, BridgeOp, WHY_NO_BRIDGE } from '../bridge';
import { html } from '../words';

export function cliPanel(title: string, help: string, op: BridgeOp, can: boolean, key: string) {
  title = zh(title);
  help = zh(help);
  if (!can) return card(html`<h2 class="md-typescale-title-large">${title}</h2><p class="help">${help}</p>${disabledWhy(WHY_NO_BRIDGE)}`);
  return card(html`<div class="row"><h2 class="md-typescale-title-large" style="flex:1">${title}</h2>${btn('Refresh', () => refresh(`cli:${key}`), { kind: 'text', icon: 'refresh' })}</div><p class="help">${help}</p>
    ${load(`cli:${key}`, () => runBridge(op), (r) => html`<pre class="cli-output">${r.ok ? r.output || zh('Nothing to show.') : zh(`That did not work: ${r.error}`)}</pre>`)}`);
}
