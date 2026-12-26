// Hand over (optional, off by default): another saved host keeps the repository and keeps offering
// it to the network, so this computer can be switched off. The other host uses its own Radicle
// identity and only keeps a copy; your key stays where it is.
import { nothing, type TemplateResult } from 'lit';
import { btn, select, textField } from '../../c';
import { runBridge } from '../../bridge';
import { desktopHosts, type SavedHost, LOCAL } from '../../hosts';
import { toast, sound } from '../../ui';
import { html, say } from '../../words';

const KEY = 'mr.handover';
const on = () => localStorage.getItem(KEY) === 'on';
let targets: SavedHost[] = [];
let target = '';
let port = '8776';
const state = new Map<string, { busy: boolean; note: string; done?: boolean }>();

async function loadTargets(redraw: () => void) {
  const h = desktopHosts();
  if (!h) return;
  const list = await h.list();
  const next = list.hosts.filter((x) => x.id !== list.active && x.id !== LOCAL && x.signedIn);
  if (next.map((x) => x.id).join() !== targets.map((x) => x.id).join()) { targets = next; if (!target && next[0]) target = next[0].id; redraw(); }
}

async function handOver(rid: string, redraw: () => void) {
  const h = desktopHosts();
  if (!h?.runOn || !target) return;
  const set = (note: string, busy = true, done?: boolean) => { state.set(rid, { busy, note, done }); redraw(); };
  set(say('Getting the other host ready'));
  const ready = await h.runOn(target, { op: 'handover-ready', rid });
  let nid = '';
  try { nid = (JSON.parse(ready.output) as { nid: string }).nid; } catch { /* below */ }
  if (!ready.ok || !nid) { set(ready.error ?? say('The other host could not get ready.'), false); return; }
  set(say('Sending it to the other host'));
  const sent = await runBridge({ op: 'handover-start', rid, to: `${nid}@${ready.hostName}:${port}` } as never);
  if (!sent.ok) { set(sent.error ?? say('It could not be sent.'), false); return; }
  await h.runOn(target, { op: 'seeds-eat', rid, want: 1 });
  set(say('The other host has the newest version and keeps offering it to the network. This computer can be switched off.'), false, true);
  sound('success'); toast(say('Handed over.'));
}

export function handoverPanel(rid: string, redraw: () => void): TemplateResult | typeof nothing {
  const h = desktopHosts();
  if (!h?.runOn) return nothing;
  void loadTargets(redraw);
  const s = state.get(rid);
  return html`<details class="handover" ?open=${on()}><summary @click=${(e: Event) => { e.preventDefault(); localStorage.setItem(KEY, on() ? 'off' : 'on'); redraw(); }}>${say('Hand it over to another host of yours (optional)')}</summary>
    ${on() ? targets.length
      ? html`<p class="help">${say('That host keeps a copy with its own identity and keeps offering it, so this computer can be switched off. Its Radicle port must be open.')}</p>
        <div class="row">${select(say('Other host'), target, targets.map((x) => [x.id, x.name] as [string, string]), (v) => { target = v; redraw(); })}
          ${textField(say('Its Radicle port'), port, (v) => { port = v.replace(/\D/g, '').slice(0, 5); }, { placeholder: '8776' })}
          ${btn(say('Hand over'), () => void handOver(rid, redraw), { kind: 'tonal', icon: 'move_up', disabled: Boolean(s?.busy) })}</div>
        ${s ? html`<p class=${s.done ? 'steps-status ok' : 'steps-status'} role="status">${s.note}</p>` : nothing}`
      : html`<p class="help">${say('Add and sign in to another host on the Hosts page first, or set one up with Material Radicle Deploy on Docker or an SSH server.')}</p>` : nothing}</details>`;
}
