// The card on the Hosts page that starts, stops and removes a Material Radicle host in Docker on
// this computer. The data volume is deleted only after the app's own confirmation.
import { nothing, TemplateResult } from 'lit';
import { bridgeCapabilities, resetBridgeCache } from '../bridge';
import { btn, progress, toggle, disabledWhy } from '../c';
import { DockerHost, DockerStatus, Outcome } from '../hosts';
import { load, refresh } from '../load';
import { superConfirm, toast } from '../ui';
import { t } from '../i18n';
import { card } from './parts';
import { html, say } from '../words';
import { showHostResult } from './host-result';

let port = 8080;
let lan = false;
let busy = '';
let lines: string[] = [];
let failure = '';

async function run(label: string, docker: DockerHost, action: () => Promise<Outcome>, done: string, update: () => void, starting = false) {
  busy = label;
  failure = '';
  lines = [];
  update();
  const stop = docker.onProgress((line) => {
    lines = [...lines, line].slice(-12);
    update();
  });
  const r = await action().catch((e): Outcome => ({ ok: false, error: String(e) }));
  stop();
  busy = '';
  if (r.ok) toast(r.message ?? done);
  else failure = r.error ?? 'That did not work.';
  if (starting) {
    const url = r.ok ? await docker.status().then((s) => s.url, () => undefined) : undefined;
    showHostResult({ ok: r.ok, url, error: failure, retry: () => void run(label, docker, action, done, update, true) });
  }
  resetBridgeCache();
  refresh('docker:');
  refresh('hosts:');
  update();
}

export function dockerCard(docker: DockerHost, update: () => void): TemplateResult {
  return card(html`<h2 class="md-typescale-title-large">Host on this computer</h2>
    <p class="help">${t('hosts.keepOn')}</p>
    ${load('docker:status', () => docker.status(), (s) => s.docker && s.container !== 'none' ? html`<p>Your host from earlier runs in Docker here. You can keep managing it below. New hosts are made with Material Radicle Deploy.</p>${dockerBody(docker, s, update)}` : deployBody(docker, s, update))}
    ${busy ? html`<div aria-busy="true">${progress()}<p role="status">${busy}…</p></div>` : nothing}
    ${lines.length ? html`<pre class="cli-output" role="log" aria-label="Docker progress">${lines.join('\n')}</pre>` : nothing}
    ${failure ? html`<p class="host-result bad" role="alert">${failure}</p>` : nothing}`);
}

/** No host from earlier: new hosts come from the separate deploy app. */
function deployBody(docker: DockerHost, s: DockerStatus, update: () => void): TemplateResult {
  return html`<p>Material Radicle Deploy puts a host on this computer, another machine over SSH, a VM, a USB stick or the cloud. It can make the host account for you, then gives back a link that was checked. Add that link above to use the host here.</p>
    <div class="row">${btn('Open Material Radicle Deploy', async () => { const r = await (docker.openDeploy?.() ?? Promise.resolve({ ok: false, error: 'This version cannot open the deploy app.' })); if (r.ok) toast(r.message ?? 'Opening'); else { failure = r.error ?? 'That did not work.'; update(); } }, { icon: 'rocket_launch', important: true })}
    ${s.docker ? btn('Delete data from an earlier host', async () => {
      if (await superConfirm(say('the Radicle identity, repositories and owner account of the local host'), 'delete', 'Delete')) await run('Deleting data', docker, () => docker.deleteData(), 'Data deleted', update);
    }, { kind: 'text', icon: 'delete_forever', disabled: Boolean(busy) }) : nothing}</div>`;
}

function dockerBody(docker: DockerHost, s: DockerStatus, update: () => void): TemplateResult {
  if (!s.docker) return html`${disabledWhy(s.why ?? 'Install Docker Desktop, start it, then check again.')}
    <div class="row">${btn('Check again', () => { resetBridgeCache(); void bridgeCapabilities(); refresh('docker:'); }, { kind: 'tonal', icon: 'refresh' })}</div>`;
  const off = Boolean(busy);
  return html`<dl class="facts"><dt>State</dt><dd>${s.container === 'none' ? 'not created' : s.container === 'stopped' ? 'stopped' : `running${s.health ? `, ${s.health}` : ''}`}</dd>
      ${s.url ? html`<dt>Address</dt><dd><code>${s.url}</code></dd>` : nothing}
      <dt>Image</dt><dd><code>${s.image}</code></dd><dt>Data volume</dt><dd><code>${s.volume}</code></dd></dl>
    ${s.container === 'none' ? html`
      <label class="account-field"><span>Port on this computer</span><input type="number" min="1024" max="65535" .value=${String(port)} @input=${(e: Event) => { port = Number((e.target as HTMLInputElement).value); }}></label>
      ${toggle('Let other devices on my network reach it', lan, (v) => { lan = v; update(); }, 'Off: only this computer. On: anyone on your network can open it, so register the owner right away.')}` : nothing}
    <div class="row">
      ${s.container !== 'running' ? btn(s.container === 'none' ? 'Start a host' : 'Start again', () => run('Starting the host', docker, () => docker.start({ port, lan }), 'The host is running', update, true), { icon: 'play_arrow', important: true, disabled: off }) : nothing}
      ${s.container === 'running' ? btn('Stop', () => run('Stopping', docker, () => docker.stop(), 'Stopped. Your data is kept.', update), { kind: 'tonal', icon: 'stop', disabled: off }) : nothing}
      ${s.container !== 'none' ? btn('Remove container', () => run('Removing the container', docker, () => docker.remove(), 'Container removed. Your data is kept.', update), { kind: 'text', icon: 'delete', disabled: off }) : nothing}
      ${s.container === 'none' ? btn('Delete data', async () => {
        if (await superConfirm(say('the Radicle identity, repositories and owner account of the local host'), 'delete', 'Delete')) await run('Deleting data', docker, () => docker.deleteData(), 'Data deleted', update);
      }, { kind: 'text', icon: 'delete_forever', disabled: off }) : nothing}
    </div>`;
}
