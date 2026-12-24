// Looks up any node through radicle-httpd, which needs no identity on this computer.
import { nothing } from 'lit';
import { api } from '../../api';
import { load } from '../../load';
import { btn, textField } from '../../c';
import { card, empty } from '../parts';
import { copyValue, redraw } from './shared';
import { html, say } from '../../words';

let typed = '';
let shown = '';

export function lookupSection() {
  const search = () => { shown = typed.trim(); redraw(); };
  return html`${card(html`<h2 class="md-typescale-title-large">Look up a node</h2><form class="row" @submit=${(e: Event) => { e.preventDefault(); search(); }}>
      ${textField(say('Node id'), typed, (v) => { typed = v; }, { placeholder: 'z6Mk…', supporting: say('The id starts with z6Mk. Yours is on the Identity page.') })}
      ${btn('Look up', search, { icon: 'search', important: true })}</form>`)}
    ${shown ? load(`peer:${shown}`, async () => ({ info: await api.peer(shown), inv: await api.inventory(shown).catch(() => [] as string[]) }), ({ info, inv }) => card(html`
      <h2 class="md-typescale-title-large">${info?.alias ?? say('Node')}</h2><p>${copyValue(shown, say('node id'))}</p>
      ${info?.agent ? html`<p>Software: ${info.agent}</p>` : nothing}
      <h3 class="md-typescale-title-medium">Repositories it seeds (${inv.length})</h3>
      ${inv.length ? html`<ul class="rows">${inv.map((rid) => html`<li><a href="#/repo/${encodeURIComponent(rid)}/source"><code>${rid}</code></a></li>`)}</ul>` : empty(say('None known to this node.'), 'inventory_2')}`)) : nothing}`;
}
