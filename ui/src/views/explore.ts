// Look around the public network: read repositories on a public Radicle server without a host of
// your own, and open Radicle links (rad:z… ids, or web addresses of Radicle explorers) straight in
// the app. Nothing can be changed while looking around.
import { nothing, type TemplateResult } from 'lit';
import { btn, icon, textField } from '../c';
import { publicView, setPublicView } from '../api';
import { refresh } from '../load';
import { pageHeader, card } from './parts';
import { toast } from '../ui';
import { html, say } from '../words';

export const PUBLIC_SERVERS = [
  { name: 'iris', url: 'https://iris.radicle.network' },
  { name: 'rosa', url: 'https://rosa.radicle.network' },
];
const RID = /rad:z[1-9A-HJ-NP-Za-km-z]{20,60}/;
const HOST = /^[A-Za-z0-9.-]{1,253}$/;
let link = '';

/** Reads a Radicle link: a bare id, or an explorer address such as …/nodes/<server>/<id>/…. */
export function readLink(text: string): { server: string; rid: string } | null {
  const t = text.trim();
  const rid = t.match(RID)?.[0];
  if (!rid) return null;
  let server = PUBLIC_SERVERS[0].url;
  try {
    const u = new URL(t);
    const parts = u.pathname.split('/').filter(Boolean);
    const at = parts.indexOf('nodes');
    if (at >= 0 && parts[at + 1] && HOST.test(parts[at + 1])) server = `https://${parts[at + 1]}`;
  } catch { /* a bare id */ }
  return { server, rid };
}

export function look(server: string, hash = '#/repos'): void {
  setPublicView(server);
  refresh('');
  location.hash = hash;
}

export function stopLooking(): void { setPublicView(null); refresh(''); location.hash = '#/home'; }

/** The line at the top of every page while looking around. */
export function publicBanner(): TemplateResult | typeof nothing {
  const base = publicView();
  if (!base) return nothing;
  return html`<div class="public-banner" role="status">${icon('travel_explore')}<span>${say(`Looking around the public server ${new URL(base).hostname}. Nothing can be changed here.`)}</span>
    ${btn(say('Back to my host'), stopLooking, { kind: 'text', icon: 'home' })}</div>`;
}

function open() {
  const got = readLink(link);
  if (!got) { toast(say('That is not a Radicle link. A link has an id that starts with rad:z.'), { tone: 'error' }); return; }
  look(got.server, `#/repo/${encodeURIComponent(got.rid)}/source`);
}

export function exploreView(): TemplateResult {
  return html`${pageHeader(say('Look around'), say('Read repositories on the public Radicle network without a host of your own.'))}
    ${card(html`<h2 class="md-typescale-title-large">${say('Open a Radicle link')}</h2>
      <p class="help">${say('Paste a repository id or the web address of a Radicle page, for example from oak.radicle.garden or app.radicle.xyz.')}</p>
      <form class="row" @submit=${(e: Event) => { e.preventDefault(); open(); }}>
        ${textField(say('Link or id'), link, (v) => (link = v), { placeholder: 'rad:z… or https://…/nodes/…/rad:z…' })}
        ${btn(say('Open'), open, { kind: 'tonal', icon: 'open_in_new' })}</form>`)}
    ${card(html`<h2 class="md-typescale-title-large">${say('Public servers')}</h2>
      <p class="help">${say('They keep public repositories for everyone. Pick one to browse.')}</p>
      <div class="row">${PUBLIC_SERVERS.map((s) => btn(say(`Browse ${s.name}`), () => look(s.url), { kind: 'tonal', icon: 'public' }))}</div>`)}
    ${publicView() ? card(html`<div class="row">${btn(say('Back to my host'), stopLooking, { icon: 'home' })}</div>`) : nothing}`;
}
