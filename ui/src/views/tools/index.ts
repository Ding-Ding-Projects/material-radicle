// The Tools page: the list, with its own search, and the door into each tool.
import { TemplateResult, nothing } from 'lit';
import { html } from '../../words';
import { t, tp } from '../../i18n';
import { btn, icon } from '../../c';
import { load, redraw } from '../../load';
import { newSearch, searchBox, filterBy } from '../../regex/search-box';
import { record } from '../../tools/record';
import { TOOLS } from './registry';
import { say } from './messages';

const search = newSearch();
const when = (at: number) => new Date(at).toLocaleString(undefined, { hour12: false, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

function home(): TemplateResult {
  const { items, error } = filterBy(search, TOOLS, (x) => `${t(x.titleKey)} ${x.about.join(' ')} ${x.words}`, redraw);
  const s = record.read();
  const last = s.list.slice(s.cut, s.cut + 3);
  const group = (title: string, list: typeof items) => list.length ? html`<section class="t-panel"><header><h2>${title}</h2></header>
    <ul class="t-list">${list.map((x) => html`<li><a href="#/tools/${x.id}">${icon(x.icon)}<span class="t-grow"><strong>${t(x.titleKey)}</strong><span class="muted">${tp(...x.about)}</span></span>${icon('chevron_right')}</a></li>`)}</ul></section>` : nothing;
  return html`<div class="tools-page">
    <header class="page-header"><div class="titles"><h1>${t('nav.tools')}</h1><p class="subtitle">${tp('Small jobs you can do here instead of in another app.', '啲濕碎嘢喺度搞得掂，唔使開第二個程式。')}</p></div></header>
    <div class="t-split">
      <div class="t-col">
        ${searchBox({ label: tp('Find a tool', '搵工具'), state: search, onChange: redraw, id: 'tools-search' })}
        ${group(tp('On this device', '喺呢部機做'), items.filter((x) => !x.host))}
        ${group(tp('Through your host', '經你部主機'), items.filter((x) => x.host))}
        ${!items.length && !error ? html`<div class="t-pad"><p>${tp('No tool matches that.', '冇工具啱呢個字。')}</p>${btn(tp('Clear the search', '清除搜尋'), () => { search.text = ''; redraw(); }, { kind: 'text' })}</div>` : nothing}
      </div>
      <div class="t-col">
        <section class="t-panel"><header><h2>${tp('Your last files', '最近整過嘅嘢')}</h2></header>
          ${last.length ? html`<ul class="t-list">${last.map((e) => html`<li><a href="#/tools/${e.tool}">${icon(e.tool === 'base64' ? 'code' : e.tool === 'types' ? 'data_object' : 'draft')}<span class="t-grow"><strong>${e.name}</strong><span class="muted">${say(e.what)}, ${when(e.at)}</span></span></a></li>`)}</ul>` : html`<p class="t-pad muted">${tp('Nothing yet. What you convert is listed here, on this device only.', '未有嘢。你轉過嘅嘢會列喺度，淨係喺呢部機。')}</p>`}
        </section>
        <section class="t-panel"><header><h2>${tp('Private by design', '天生保密')}</h2></header><p class="t-pad muted">${tp('The tools on this device never send a file anywhere, and every one has a size limit. The API client and local models work through your host.', '喺呢部機做嘅工具唔會將檔案送去任何地方，每樣都有大小上限。API client 同本機模型就要經你部主機。')}</p></section>
      </div>
    </div>
  </div>`;
}

export function toolsView(params: string[]): TemplateResult {
  const tool = TOOLS.find((x) => x.id === params[0]);
  if (!tool) return home();
  return load(`tool:${tool.id}`, tool.load, (m) => html`<div class="tools-page">${m.view(params.slice(1))}</div>`);
}
