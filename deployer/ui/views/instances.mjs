// The instances table, one instance with its log, and removal as its own screen.
import { html, nothing } from 'lit';
import { shared } from '../shared.mjs';
import { statusOf, STATUS_LOOK, filterInstances } from '../format.mjs';
import { api, state, draw, go, tr, tx, icon, badge, button, holdButton, whyOff, facts, head, screen, spacer, safely, copy, open, clock, stamp, titleOf, busy, radio, focusHeading, errorText } from '../common.mjs';

const BUSY = ['Another action on this instance is still running. It turns on when that ends.', '呢個部署仲有另一個動作做緊，做完就用得。'];

export async function loadInstances() {
  const read = await safely(() => api.instances());
  state.instances = read ?? [];
  state.instancesRead = !!read;
  draw();
  await Promise.all(state.instances.map((item) => checkHealth(item.id)));
}

export async function checkHealth(id) {
  state.health[id] = null;
  draw();
  state.health[id] = await safely(() => api.health(id));
  draw();
}

export const act = (id, name) => safely(async () => { state.menu = null; await api.action(id, name, {}); draw(); });

const status = (item) => {
  const word = statusOf(item, state.health[item.id]);
  const [tone, name] = STATUS_LOOK[word];
  // A written drive whose address nobody has typed or found yet is not "not answering".
  if (state.health[item.id]?.pending) return badge(tr('waitingAddress'), 'plain', 'search');
  return badge(tr(`is_${word}`), tone, name);
};
const where = (item) => [titleOf(item.target), item.connection?.sshHost].filter(Boolean).join(', ');
const address = (item) => item.url ?? '';
const reachWord = (item) => (item.reach === 'local' ? tr('reachShortLocal') : item.reach === 'lan' ? tr('reachShortLan') : item.tunnel ? tr('reachShortTunnel') : '');

export function removeAction(item) {
  state.menu = null;
  go(`remove/${item.id}`);
}

const panels = import.meta.glob('../targets/*.mjs', { eager: true, import: 'default' });
const needsAddress = (item) => !item.url && !!panels[`../targets/${item.target}.mjs`]?.after;
function findAddress(item) {
  state.menu = null;
  state.find = item;
  draw();
  document.querySelector('#find-close')?.focus();
}

function menu(item) {
  const can = (n) => item.actions.includes(n);
  const run = (n) => () => act(item.id, n);
  const entries = [
    [tr('details'), () => go(`instance/${item.id}`)],
    can('start') && [tr('start'), run('start')],
    can('stop') && [tr('stop'), run('stop')],
    can('restart') && [tr('restart'), run('restart')],
    needsAddress(item) && [tr('findAddress'), () => findAddress(item)],
    can('logs') && [tr('logs'), () => go(`instance/${item.id}`)],
    can('terminal') && [tr('terminal'), run('terminal')],
    can('workflow') && [tr('workflow'), run('workflow')],
    can('update') && [tr('update'), run('update')],
    can('duplicate') && [tr('duplicate'), run('duplicate')],
    [tr('refresh'), () => { state.menu = null; checkHealth(item.id); }],
    item.url && [tr('copyLink'), () => { state.menu = null; copy(item.url); }],
    can('remove') && [tr('remove'), () => removeAction(item)],
  ].filter(Boolean);
  const isOpen = state.menu === item.id;
  const toggle = () => {
    state.menu = isOpen ? null : item.id;
    draw();
    if (!isOpen) requestAnimationFrame(() => document.querySelector('.menu button')?.focus());
  };
  const keys = (e) => {
    const all = [...e.currentTarget.querySelectorAll('button')];
    const at = all.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus(); }
  };
  return html`<span class="menu-wrap"><button type="button" class="iconbtn" aria-haspopup="menu" aria-expanded=${isOpen ? 'true' : 'false'} aria-label="${tr('more')}: ${item.name}" @click=${toggle}>${icon('more_vert')}</button>
    ${isOpen ? html`<div class="menu" role="menu" @keydown=${keys}>${entries.map(([label, on]) => html`<button type="button" role="menuitem" aria-disabled=${busy(item.id) ? 'true' : nothing} data-why=${busy(item.id) ? whyOff(BUSY) : nothing} @click=${busy(item.id) ? nothing : on}>${label}</button>`)}</div>` : nothing}</span>`;
}

function emptyBody() {
  const ready = (state.targets ?? []).filter((t) => t.available);
  return html`<section><h2 class="big">${tr('nothingYet')}</h2><p class="muted">${tr('nothingYetHelp')}</p><p>${button(tr('chooseATarget'), { kind: 'filled', on: () => go('home') })}</p></section>
    ${ready.length ? html`<section class="narrow"><h2>${tr('readyNowTitle')}</h2><div class="box">${ready.map((t) => html`<div class="line">${icon('check_circle')}<span class="grow"><strong>${tx(t.title)}</strong><span class="muted block">${tx(t.why)}</span></span><span class="muted">${tr('ready')}</span></div>`)}</div></section>` : nothing}
    <p class="muted">${tr('onlyHere')}</p>`;
}

// Several at once. Each row that is left out says why, and removal keeps every row's data.
const picked = new shared.Selection();
const together = (id, icon, name = id) => ({
  id, icon, label: tr(name), destructive: id === 'remove', said: (n) => tr('bulkStarted', n),
  skip: (i) => (busy(i.id) ? tr('bulkBusy') : id !== 'check' && !i.actions.includes(id) ? tr('bulkCannot') : null),
  run: (items) => { for (const i of items) if (id === 'check') checkHealth(i.id); else safely(() => api.action(i.id, id, id === 'remove' ? { deleteData: false } : {})); },
});
const bulk = (items, found) => html`<div class="companion bulk">${shared.bulkBar({ sel: picked, page: found, matches: found, idOf: (i) => i.id, title: (i) => i.name, update: draw,
  actions: [together('check', 'refresh', 'refresh'), together('start', 'play_arrow'), together('stop', 'stop'), together('restart', 'restart_alt'), together('update', 'upgrade'), together('remove', 'delete', 'removeKeep')] })}</div>`;

export function instancesScreen() {
  const items = state.instances;
  if (!items.length) return screen({ top: head(tr('instances')), body: emptyBody() });
  const found = filterInstances(items, state.search, state.regex, (i) => [i.name, where(i), address(i)]);
  const searching = (e) => { state.search = e.target.value; draw(); };
  return screen({
    top: head(tr('instances'), '', html`${button(tr('checkAll'), { kind: 'outlined', icon: 'refresh', on: loadInstances })}${button(tr('newDeployment'), { kind: 'filled', icon: 'add', on: () => go('home') })}`),
    body: html`<div class="row findrow"><label class="search">${icon('search')}<input type="search" aria-label=${tr('findInstances')} placeholder=${tr('findInstances')} .value=${state.search} @input=${searching}></label>
        <button type="button" class="rx" aria-pressed=${state.regex ? 'true' : 'false'} title=${tr('selRegex')} aria-label=${tr('selRegex')} @click=${() => { state.regex = !state.regex; draw(); }}>.*</button>
        <span class="muted" role="status">${found.error ? '' : state.search ? tr('selMatch', found.list.length, items.length) : tr('instanceCount', items.length)}</span></div>
      ${found.error ? html`<p class="error-text" role="alert">${tr('selBad')}: ${found.error}</p>` : nothing}
      ${items.length > 1 ? bulk(items, found.list) : nothing}
      <div class="box table-box"><table><thead><tr>${items.length > 1 ? html`<th class="pick"><span class="sr">${tr('selChoose')}</span></th>` : nothing}<th>${tr('name')}</th><th>${tr('status')}</th><th>${tr('address')}</th><th>${tr('version')}</th><th>${tr('actions')}</th></tr></thead>
        <tbody>${found.list.map((item) => {
          const health = state.health[item.id];
          return html`<tr data-m="instance:${item.id}">
          ${items.length > 1 ? html`<td class="pick">${shared.rowCheck(picked, item.id, found.list.map((i) => i.id), item.name, draw)}</td>` : nothing}
          <td data-label=${tr('name')}><a href="#/instance/${item.id}">${item.name}</a><span class="muted block">${where(item)}</span></td>
          <td data-label=${tr('status')}>${status(item)}${busy(item.id) ? html`<span class="muted block">${tr('working')}</span>` : health?.checkedAt ? html`<span class="muted block">${tr('checkedShort', clock(health.checkedAt, false))}</span>` : nothing}</td>
          <td data-label=${tr('address')}><code>${address(item) || tr('noAddress')}</code><span class="muted block">${reachWord(item)}</span></td>
          <td data-label=${tr('version')}><code>${tx(item.version ?? '')}</code></td>
          <td class="acts" data-label=${tr('actions')}><button type="button" class="iconbtn primary" aria-disabled=${!item.url || !health?.ok ? 'true' : nothing} data-why=${whyOff(!item.url ? ['This instance has no address yet. Open its details and find the address.', '呢個部署仲未有地址。打開詳情去搵。'] : !health?.ok && ['The host does not answer at its address. Start it, or check it again in its details.', '主機喺嗰個地址冇回應。開返佢，或者喺詳情再檢查。'])} aria-label="${tr('open')}: ${item.name}" @click=${() => item.url && health?.ok && open(item.url)}>${icon('open_in_new')}</button>${menu(item)}</td></tr>`;
        })}</tbody></table></div>
      ${found.list.length ? nothing : html`<p class="muted">${tr('noMatch')}</p>`}
      <p class="muted">${tr('onlyOursList')}</p>`,
  });
}

export async function loadLogs(id) {
  const item = state.instances.find((i) => i.id === id);
  if (item?.actions.includes('logs') && !busy(id)) await safely(() => api.action(id, 'logs', {}));
}

export function detailScreen(id) {
  const item = state.instances.find((i) => i.id === id);
  if (!item) return screen({ top: head(tr('instances')), body: html`<p>${tr('gone')}</p>`, foot: button(tr('back'), { kind: 'text', icon: 'arrow_back', on: () => go('instances') }) });
  const can = (n) => item.actions.includes(n);
  const health = state.health[id];
  const off = busy(id) && BUSY;
  const log = state.logs[id];
  return screen({
    top: head(item.name, where(item), html`
      ${can('start') && health && !health.ok ? button(tr('start'), { kind: 'outlined', icon: 'play_arrow', off, on: () => act(id, 'start') }) : nothing}
      ${needsAddress(item) ? button(tr('findAddress'), { kind: 'tonal', icon: 'search', on: () => findAddress(item) }) : nothing}
      ${can('stop') ? button(tr('stop'), { kind: 'outlined', icon: 'stop', off, on: () => act(id, 'stop') }) : nothing}
      ${can('restart') ? button(tr('restart'), { kind: 'outlined', icon: 'restart_alt', off, on: () => act(id, 'restart') }) : nothing}
      ${can('terminal') ? button(tr('terminal'), { kind: 'outlined', icon: 'terminal', off, on: () => act(id, 'terminal') }) : nothing}
      ${can('workflow') ? button(tr('workflow'), { kind: 'outlined', icon: 'description', off, on: () => act(id, 'workflow') }) : nothing}
      ${can('update') ? button(tr('update'), { kind: 'filled', icon: 'upgrade', off, on: () => act(id, 'update') }) : nothing}`),
    body: html`<div class="box status-box"><div class="row">${status(item)}<code class="grow">${address(item) || tr('noAddress')}</code>
        ${item.url ? html`${button(tr('copy'), { kind: 'text', icon: 'content_copy', on: () => copy(item.url) })}${button(tr('open'), { kind: 'tonal', icon: 'open_in_new', on: () => open(item.url) })}` : nothing}
        ${button(tr('refresh'), { kind: 'text', icon: 'refresh', on: () => checkHealth(id) })}</div>
        <p class="muted">${health ? `${tx(health.detail)}${health.checkedAt ? ` · ${tr('checkedShort', clock(health.checkedAt))}` : ''}` : tr('checking')}</p>
        ${item.tunnel ? html`<pre tabindex="0" aria-label=${tr('sshCommand')}>${item.tunnel.command}</pre>` : nothing}</div>
      ${off ? html`<div class="progress busy" role="progressbar" aria-label=${tr('working')}><i></i></div>` : nothing}
      ${can('logs') ? html`<section class="grow-section"><div class="row"><h2 class="grow">${tr('logs')}</h2>${button(tr('reloadLog'), { kind: 'text', icon: 'refresh', off, on: () => loadLogs(id) })}${button(tr('copy'), { kind: 'text', icon: 'content_copy', off: !log && ['The log is empty or not read yet. Press Read again.', '紀錄係空嘅或者未讀。撳「再讀」。'], on: () => copy(log) })}</div>
        <pre class="log tall" tabindex="0" aria-label=${tr('logs')}>${log ?? tr('checking')}</pre></section>` : nothing}`,
    side: html`<section><h2>${tr('details')}</h2>${facts([
      [tr('container'), html`<code>${item.name}</code>`], item.volume ? [tr('volume'), html`<code>${item.volume}</code>`] : null,
      item.version ? [tr('image'), html`<code>${tx(item.version)}</code>`] : null, item.createdAt ? [tr('made'), stamp(item.createdAt)] : null,
      item.ports ? [tr('webPort'), item.ports.web] : null, item.ports ? [tr('peerPort'), item.ports.peer] : null,
    ])}</section>
    ${can('remove') ? html`<section class="rule"><h2>${tr('remove')}</h2><p class="muted">${tr('removeHelp')}</p>${button(tr('removeInstance'), { kind: 'outlined', icon: 'delete', off, on: () => removeAction(item) })}</section>` : nothing}`,
    foot: html`${button(tr('back'), { kind: 'text', icon: 'arrow_back', on: () => go('instances') })}`,
  });
}

export async function openRemoval(id) {
  state.removal = null;
  if (!state.instances.length) state.instances = (await safely(() => api.instances())) ?? [];
  const item = state.instances.find((i) => i.id === id);
  if (!item) return;
  let preview;
  try { preview = await api.removal(id); } catch (error) {
    state.removal = { item, failed: errorText(error) };
    return draw();
  }
  state.removal = { item, preview, deleteData: !preview.removes.length, typed: '' };
  draw();
}

export function removeScreen(id) {
  const r = state.removal?.item.id === id ? state.removal : null;
  if (!r) return screen({ top: head(tr('removeTitle')), body: html`<p role="status">${tr('checking')}</p>`, foot: button(tr('cancel'), { kind: 'text', on: () => go('instances') }) });
  const { item, preview } = r;
  if (r.failed) return screen({ top: head(tr('removeName', item.name), where(item)), body: html`<div class="note bad" role="alert">${icon('error')}<span class="grow">${r.failed}</span></div>`,
    foot: html`${button(tr('cancel'), { kind: 'text', on: () => go('instances') })}${spacer()}${button(tr('checkAgain'), { kind: 'filled', icon: 'refresh', on: () => openRemoval(id) })}` });
  const hasData = preview.data.length > 0;
  const locked = r.deleteData ? r.typed !== item.name : !preview.removes.length;
  const list = (rows) => facts(rows.map((x) => [tx(x.kind), tx(x.name)]));
  const confirm = () => safely(async () => {
    await api.action(item.id, 'remove', { deleteData: r.deleteData, confirmName: r.typed });
    state.removal = null;
    go('instances');
  });
  return screen({
    top: head(tr('removeName', item.name), where(item)),
    body: html`<p>${tr(preview.removes.length ? 'stopsWorking' : 'onlyData')}</p>
      ${hasData ? html`<fieldset class="group"><legend>${tr('whatData')}</legend>
        ${radio({ name: 'data', title: tr('keepData'), detail: tr('keepDataHelp'), checked: !r.deleteData, off: !preview.removes.length && ['Only the data is left of this instance, so there is nothing else to remove.', '呢個部署淨返資料，冇其他嘢可以移除。'], pick: () => { r.deleteData = false; draw(); } })}
        ${radio({ name: 'data', title: tr('deleteAlso'), detail: tr('deleteAlsoHelp'), checked: r.deleteData, pick: () => { r.deleteData = true; draw(); } })}</fieldset>` : nothing}
      ${r.deleteData ? html`<div class="field narrow"><label for="confirm-name">${tr('typeName', item.name)}</label><input id="confirm-name" autocomplete="off" spellcheck="false" .value=${r.typed} @input=${(e) => { r.typed = e.target.value; draw(); }}></div>` : nothing}`,
    side: html`${preview.removes.length ? html`<section><h2>${tr('whatGoes')}</h2>${list(preview.removes)}${r.deleteData && hasData ? list(preview.data) : nothing}</section>` : r.deleteData ? html`<section><h2>${tr('whatGoes')}</h2>${list(preview.data)}</section>` : nothing}
      ${!r.deleteData && hasData ? html`<section><h2>${tr('whatStays')}</h2>${list(preview.data)}</section>` : nothing}`,
    foot: html`${button(tr('cancel'), { kind: 'text', id: 'remove-no', on: () => { state.removal = null; go('instances'); } })}${spacer()}
      ${(r.deleteData ? holdButton : button)(r.deleteData ? tr('holdTo', tr('removeAndDelete')) : tr('removeKeep'), { kind: 'danger', off: locked && (r.deleteData ? ['Type the exact name of the instance above. That is the check before data is deleted.', '喺上面打番個部署嘅名，先可以刪除資料。'] : ['There is nothing to remove but the data. Choose to delete the data as well.', '淨返資料可以移除。揀埋「刪除資料」。']), on: confirm })}`,
  });
}
