// The repositories your server mirrors, on the overview of "Your server".
import { api } from '../../api';
import { load } from '../../load';
import { btn } from '../../c';
import { canAct } from '../../bridge';
import { superConfirm } from '../../ui';
import { card } from '../parts';
import { act } from '../node/shared';
import { html, say } from '../../words';
import { repoLine } from './dashboard';
import { bi } from './l';

export function mirroredList() {
  return load('hub-mirrored', () => api.repos('all'), (repos) => card(html`<h2>${bi('Mirrored repositories', '鏡像緊嘅倉庫')} <span class="count-pill">${repos.length}</span></h2>
    ${repos.length ? html`<ul class="hub-rows">${repos.map((r) => repoLine(r, btn(bi('Stop mirroring', '停止鏡像'), async () => {
      if (await superConfirm(say('this repository on this node'), r.name, bi('Stop mirroring', '停止鏡像'))) await act({ op: 'unseed', rid: r.rid }, bi('Stopped mirroring', '停咗鏡像'), 'hub-mirrored');
    }, { kind: 'text', disabled: !canAct() })))}</ul>` : html`<p class="muted">${bi('Your server mirrors nothing yet.', '你部伺服器未鏡像任何嘢。')}</p>`}`));
}
