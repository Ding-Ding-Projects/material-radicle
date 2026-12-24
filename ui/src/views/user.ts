import { api, shortId } from '../api';
import { load } from '../load';
import { pageHeader, card, empty } from './parts';
import { icon, btn } from '../c';
import { canAct } from '../bridge';
import { confirm } from '../ui';
import { act, copyValue, whyNoHost } from './node/shared';
import { html, say } from '../words';
import { hub } from './github/l';
import { profile } from './github/profile';

export function userView(params: string[], update: () => void) {
  const did = params[0] ?? '';
  const nid = did.replace(/^did:key:/, '');
  const block = async () => {
    if (await confirm(say('Block this node?'), say`Your node stops fetching what ${shortId(did)} publishes. Any follow policy for it is replaced. You can unblock it under Nodes, Policies.`, 'Block')) await act({ op: 'block', target: nid }, 'Blocked', 'follows');
  };
  const actions = html`<div class="row">${btn('Follow', () => act({ op: 'follow', nid }, 'Following', 'follows'), { icon: 'person_add', disabled: !canAct() })}
        ${btn('Unfollow', () => act({ op: 'unfollow', nid }, 'Unfollowed', 'follows'), { kind: 'text', icon: 'person_remove', disabled: !canAct() })}
        ${btn('Block', block, { kind: 'text', icon: 'block', disabled: !canAct() })}</div>${whyNoHost()}`;
  if (hub()) return profile(did, actions, html``, update);
  return html`${pageHeader(shortId(did), say('A person on the Radicle network and the repositories they are a delegate of.'))}
    ${card(html`<dl class="facts people-facts"><dt>DID</dt><dd>${copyValue(did, say('DID'))}</dd><dt>Node id</dt><dd>${copyValue(nid, say('node id'))}</dd></dl>
      ${actions}`)}
    ${load(`user:${did}`, () => api.delegateRepos(did), (repos) => repos.length ? html`<div class="repo-grid">${repos.map((r) => card(html`<a class="repo-card-link" href="#/repo/${encodeURIComponent(r.rid)}/source"><h2 class="md-typescale-title-large">${icon('folder')} ${r.name}</h2></a><p>${r.description}</p>`, 'repo-card'))}</div>` : empty(say('This node knows no repositories where they are a delegate.'), 'person_off'))}`;
}
