import { html } from 'lit';
import { api, shortId } from '../api';
import { load } from '../load';
import { pageHeader, card, idChip, empty } from './parts';
import { icon } from '../c';

export function userView(params: string[]) {
  const did = params[0] ?? '';
  return html`${pageHeader(shortId(did), 'A person on the Radicle network and the repositories they are a delegate of.')}
    ${card(html`<dl class="facts"><dt>DID</dt><dd>${idChip(did, 'DID')}</dd><dt>Node id</dt><dd>${idChip(did.replace(/^did:key:/, ''), 'Node id')}</dd></dl>`)}
    ${load(`user:${did}`, () => api.delegateRepos(did), (repos) => repos.length ? html`<div class="repo-grid">${repos.map((r) => card(html`<a class="repo-card-link" href="#/repo/${encodeURIComponent(r.rid)}/source"><h2 class="md-typescale-title-large">${icon('folder')} ${r.name}</h2></a><p>${r.description}</p>`, 'repo-card'))}</div>` : empty('This node knows no repositories where they are a delegate.', 'person_off'))}`;
}
