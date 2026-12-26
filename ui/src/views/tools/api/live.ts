// Live connections: a WebSocket or a stream of server events (SSE), with every message shown as it
// comes and a box to send. The address must be on the allowed list, like any request, because
// the connection is made from this window.
import { nothing, type TemplateResult } from 'lit';
import { btn, select, textField } from '../../../c';
import { t, tf } from '../../../i18n';
import { html } from '../../../words';
import { formatTime } from '../../../ui';

interface Line { at: number; dir: 'in' | 'out' | 'note'; text: string }
let kind: 'ws' | 'sse' = 'ws';
let address = '';
let outgoing = '';
let ws: WebSocket | null = null;
let es: EventSource | null = null;
let state: 'closed' | 'opening' | 'open' = 'closed';
const lines: Line[] = [];
const add = (dir: Line['dir'], text: string, draw: () => void) => { lines.push({ at: Date.now(), dir, text: text.length > 20_000 ? `${text.slice(0, 20_000)}…` : text }); if (lines.length > 500) lines.shift(); draw(); };

/** http(s) origin of a ws(s) or http(s) address, for the allowed list. */
export function originFor(text: string): string | null {
  try { const u = new URL(text); const proto = u.protocol === 'wss:' ? 'https:' : u.protocol === 'ws:' ? 'http:' : u.protocol; return ['http:', 'https:'].includes(proto) ? `${proto}//${u.host}` : null; } catch { return null; }
}

function close(draw: () => void) {
  ws?.close(); es?.close(); ws = null; es = null;
  if (state !== 'closed') add('note', t('api.live.closed'), draw);
  state = 'closed'; draw();
}

function connect(allowed: string[], draw: () => void) {
  const origin = originFor(address);
  if (!origin) { add('note', t('api.live.badAddress'), draw); return; }
  if (!allowed.includes(origin)) { add('note', tf('api.live.notAllowed', { address: origin }), draw); return; }
  close(draw);
  state = 'opening'; draw();
  try {
    if (kind === 'ws') {
      ws = new WebSocket(address);
      ws.onopen = () => { state = 'open'; add('note', t('api.live.open'), draw); };
      ws.onmessage = (e) => add('in', typeof e.data === 'string' ? e.data : t('api.answer.binary'), draw);
      ws.onerror = () => add('note', t('api.live.error'), draw);
      ws.onclose = (e) => { state = 'closed'; ws = null; add('note', tf('api.live.endedCode', { code: e.code }), draw); };
    } else {
      es = new EventSource(address);
      es.onopen = () => { state = 'open'; add('note', t('api.live.open'), draw); };
      es.onmessage = (e) => add('in', e.data, draw);
      es.onerror = () => { add('note', t('api.live.error'), draw); if (es?.readyState === EventSource.CLOSED) { state = 'closed'; es = null; draw(); } };
    }
  } catch (e) { state = 'closed'; add('note', String(e), draw); }
}

export function livePage(allowed: string[], draw: () => void): TemplateResult {
  const sendNow = () => { if (ws && state === 'open' && outgoing) { ws.send(outgoing); add('out', outgoing, draw); outgoing = ''; draw(); } };
  return html`<section class="card api-live">
    <p class="help">${t('api.live.help')}</p>
    <form class="row" @submit=${(e: Event) => { e.preventDefault(); connect(allowed, draw); }}>
      ${select(t('api.live.kind'), kind, [['ws', 'WebSocket'], ['sse', t('api.live.sse')]], (v) => { kind = v as 'ws' | 'sse'; draw(); })}
      ${textField(t('api.address'), address, (v) => (address = v.trim()), { placeholder: kind === 'ws' ? 'wss://' : 'https://' })}
      ${state === 'closed' ? btn(t('api.live.connect'), () => connect(allowed, draw), { icon: 'cable' }) : btn(t('api.live.disconnect'), () => close(draw), { kind: 'outlined', icon: 'link_off' })}
    </form>
    <p class="muted" role="status">${t(`api.live.state.${state}`)}</p>
    ${kind === 'ws' ? html`<form class="row" @submit=${(e: Event) => { e.preventDefault(); sendNow(); }}>${textField(t('api.live.message'), outgoing, (v) => (outgoing = v), { multiline: true, rows: 2 })}${btn(t('api.send'), sendNow, { kind: 'tonal', icon: 'send', disabled: state !== 'open' })}</form>` : nothing}
    <ol class="api-live-log" aria-live="polite">${lines.map((l) => html`<li class=${`live-${l.dir}`}><span class="muted">${formatTime(l.at)}</span> <strong>${l.dir === 'in' ? '↓' : l.dir === 'out' ? '↑' : '•'}</strong> <span data-user-text>${l.text}</span></li>`)}</ol>
    ${lines.length ? btn(t('api.live.clear'), () => { lines.length = 0; draw(); }, { kind: 'text', icon: 'clear_all' }) : nothing}
  </section>`;
}
