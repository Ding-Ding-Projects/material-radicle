// The whole checklist from docs/FEATURES.md, with honest states.
import { esc, t } from '../lib/html.mjs';
import { AREA_YUE } from '../lib/features.mjs';
import { searchBox } from '../lib/search-box.mjs';
import { slugOf } from '../lib/content.mjs';
import { FEATURE_YUE, WHY_YUE } from '../lib/features-yue.mjs';

const two = (en, yue) => (yue ? t(esc(en), esc(yue)) : esc(en));

/** "Create or unlock an identity (rad auth)" is a name and a command; other brackets are a reason. */
export function describe(f) {
  const m = f.name.match(/^(.*?) \((.+)\)$/);
  const tail = m?.[2] ?? '';
  const command = /^(rad|git) /.test(tail) && !/ has no /.test(tail);
  const ok = f.state === 'done';
  return { title: m && (command || !ok) ? m[1] : f.name, command: command ? tail : '', why: !ok && !command && tail ? `${tail[0].toUpperCase()}${tail.slice(1)}.` : '', area: f.area, ok, id: f.id };
}

export function featuresPage({ data, base }) {
  const list = data.features.map(describe);
  const part = list.length - data.done;
  const chip = (attr, value, label, on) => `<button class="chip" type="button" data-${attr}="${value}" aria-pressed="${on}">${label}</button>`;
  return {
    scripts: ['search.js'],
    body: `<div class="wrap"><div class="head-page"><h1 class="page">${t(`<span class="keep-together">${data.done} work.</span> <span class="keep-together">${part} work in part.</span>`, `${data.done} 個用得，${part} 個得一半。`)}</h1>
<p class="lead">${t('This is the whole checklist, taken from the project’s own list. A network or Git feature counts as working only after it passes a test with two real Radicle nodes.', '呢個係成份清單，直接由專案嘅清單攞。網絡同 Git 功能要喺兩個真節點上測過先算得。')}</p>
<div class="bars">${searchBox('Search the features', 'What it does, or its rad command', '搜尋功能', '功能係做乜，或者佢嘅 rad 指令')}
<div class="rowline" role="group" aria-label="State" data-yue-aria-label="狀態">${chip('state', '', `${t('All', '全部')} ${list.length}`, true)}${chip('state', 'done', `${t('Works', '用得')} ${data.done}`, false)}${chip('state', 'part', `${t('In part', '得一半')} ${part}`, false)}</div>
<div class="rowline" role="group" aria-label="Area" data-yue-aria-label="範疇">${data.areas.map((a) => chip('area', slugOf(a), AREA_YUE[a] && AREA_YUE[a] !== a ? t(a, AREA_YUE[a]) : a, false)).join('')}</div></div></div>
<div id="results" data-mode="features" data-index="${base}search-index.json" data-root="">
${data.areas.map((area) => `<section class="group flist" data-area="${slugOf(area)}"><h2>${AREA_YUE[area] && AREA_YUE[area] !== area ? t(area, AREA_YUE[area]) : area}</h2><ul class="feats">${list.filter((f) => f.area === area).map((f) => `<li id="f-${f.id}" class="${f.ok ? '' : 'part'}" data-state="${f.ok ? 'done' : 'part'}" data-text="${esc(`${f.title} ${f.command} ${f.why} ${f.area} ${FEATURE_YUE[f.id] ?? ''}`)}"><i></i><strong>${two(f.title, FEATURE_YUE[f.id])}<b class="sr">. ${f.ok ? t('Works', '用得') : t('Works in part', '得一半')}</b></strong>${f.command ? `<code>${esc(f.command)}</code>` : ''}${f.why ? `<span class="why">${two(f.why, WHY_YUE[f.id])}</span>` : ''}</li>`).join('')}</ul></section>`).join('\n')}
<p class="none" hidden><button class="btn line" type="button" data-reset>${t('Show every feature', '顯示全部功能')}</button></p></div></div>`,
  };
}
