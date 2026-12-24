// A profile in the GitHub layout: the repositories a person maintains and their account ID.
import { TemplateResult } from 'lit';
import { api, authorName, RepoSummary, shortId } from '../../api';
import { load } from '../../load';
import { btn, icon } from '../../c';
import { settings } from '../../settings';
import { canAct } from '../../bridge';
import { card, empty, pageHeader } from '../parts';
import { copyValue } from '../node/shared';
import { didOf, selfDid } from '../repo/common';
import { html, say } from '../../words';
import { repoLine } from './dashboard';
import { bi } from './l';

function favourite(r: RepoSummary, update: () => void): TemplateResult {
  const fav = settings.get().favourites.includes(r.rid);
  return btn(bi('Favourite', '心水'), () => {
    const list = settings.get().favourites;
    settings.set({ favourites: fav ? list.filter((x) => x !== r.rid) : [...list, r.rid] });
    update();
  }, { kind: fav ? 'tonal' : 'outlined', icon: fav ? 'star' : 'star_outline' });
}

/** `actions` are the buttons the other layout has for this person; `rest` is anything it shows below. */
export function profile(did: string, actions: TemplateResult, rest: TemplateResult, update: () => void): TemplateResult {
  return load(`user:${did}`, () => api.delegateRepos(did), (repos) => {
    const who = repos.flatMap((r) => r.delegates).find((d) => didOf(d.id) === did);
    const name = who ? authorName(who) : shortId(did);
    return html`${pageHeader(name, bi(`Maintains ${repos.length} ${repos.length === 1 ? 'repository' : 'repositories'}`, `維護緊 ${repos.length} 個倉庫`))}
      <div class="hub-columns"><div class="hub-main">
        ${repos.length ? card(html`<h2>${bi('Repositories', '倉庫')} <span class="count-pill">${repos.length}</span></h2><ul class="hub-rows">${repos.map((r) => repoLine(r, favourite(r, update)))}</ul>`)
          : empty(say('This node knows no repositories where they are a delegate.'), 'person_off')}
        ${rest}</div>
      <aside class="hub-side">
        <div class="hub-face" aria-hidden="true">${who ? name.slice(0, 1).toUpperCase() : icon('person')}</div>
        ${card(html`<h2>${bi('Account ID', '帳戶 ID')}</h2>${copyValue(did, bi('account ID', '帳戶 ID'))}
          <p class="help">${bi('Give this to someone who wants to add you as a maintainer or follow you. Two people can use the same username; the account ID tells them apart.', '有人想加你做維護者或者追蹤你，就俾呢個佢。用戶名可以撞，帳戶 ID 唔會。')}</p>
          ${actions}`)}
      </aside></div>`;
  });
}

/** Your own profile, above the account and key panels. */
export function ownProfile(rest: TemplateResult, update: () => void): TemplateResult {
  return load(`hub-me:${canAct()}`, () => selfDid(), (me) => (me ? profile(me, html``, html`<h2>${bi('Account and keys', '帳戶同鎖匙')}</h2>${rest}`, update) : html`${pageHeader(bi('Profile', '個人檔案'))}${rest}`));
}
