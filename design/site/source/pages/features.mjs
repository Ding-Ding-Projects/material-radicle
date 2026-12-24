import { areas, done, features } from '../parts.mjs';
import { searchBox, searchMethods, searchState, searchVals } from '../search.mjs';

// "Create or unlock an identity (rad auth)" is a name and a command; other brackets are kept as a reason.
const LIST = features.map((f) => {
  const m = f.name.match(/^(.*?) \((.+)\)$/); const tail = m?.[2] ?? '';
  const isCmd = /^(rad|git) /.test(tail) && !/ has no /.test(tail);
  return { t: m && (isCmd || f.state !== 'done') ? m[1] : f.name, cmd: isCmd ? tail : '', why: f.state !== 'done' && !isCmd && tail ? tail[0].toUpperCase() + tail.slice(1) + '.' : '', area: f.area, ok: f.state === 'done' };
});

export const featuresPage = {
  title: 'Features: Material Radicle', current: 'Features',
  state: `${searchState}, show: 0, area: ''`,
  methods: searchMethods,
  vals: `...(() => {
const find = this.finder();
const all = ${JSON.stringify(LIST)};
const fits = (f) => (s.show === 0 || (s.show === 1) === f.ok) && (!s.area || f.area === s.area) && find.test(f.t + ' ' + f.cmd + ' ' + f.why + ' ' + f.area);
const found = all.filter(fits);
return {
marks: all.map((f) => ({ cls: (f.ok ? '' : 'half ') + (fits(f) ? '' : 'out') })),
groups: ${JSON.stringify(areas)}.map((name) => ({ name, rows: found.filter((f) => f.area === name).map((f) => ({ ...f, cls: f.ok ? '' : 'part', says: f.ok ? 'Works' : 'Works in part' })) })).filter((g) => g.rows.length),
empty: found.length === 0,
${searchVals('found.length', 'feature', 'Search by what it does or by its rad command.')} };
})(),
all: s.show === 0, ok: s.show === 1, part: s.show === 2, pickAll: () => this.setState({ show: 0 }), pickOk: () => this.setState({ show: 1 }), pickPart: () => this.setState({ show: 2 }),
reset: () => this.setState({ q: '', show: 0, area: '' }),
${areas.map((a, i) => `a${i}: s.area === '${a}', pickA${i}: () => this.setState({ area: this.state.area === '${a}' ? '' : '${a}' }),`).join('\n')}`,
  body: `
<main><div class="wrap">
<div class="head-page"><h1 class="page"><span style="display: inline-block">${done} work.</span> <span style="display: inline-block">${features.length - done} work in part.</span></h1>
<p class="lead">This is the whole checklist, taken from the project’s own list. A network or Git feature counts as working only after it passes a test with two real Radicle nodes.</p>
<div class="map" aria-hidden="true"><sc-for list="{{marks}}" as="m" hint-placeholder-count="${features.length}"><i class="{{m.cls}}"></i></sc-for></div>
<div class="bars">${searchBox('Search the features', 'Search the features')}
<div class="rowline" role="group" aria-label="State"><button class="chip" type="button" aria-pressed="{{all}}" onClick="{{pickAll}}">All ${features.length}</button><button class="chip" type="button" aria-pressed="{{ok}}" onClick="{{pickOk}}">Works ${done}</button><button class="chip" type="button" aria-pressed="{{part}}" onClick="{{pickPart}}">In part ${features.length - done}</button></div>
<div class="rowline" role="group" aria-label="Area">${areas.map((a, i) => `<button class="chip" type="button" aria-pressed="{{a${i}}}" onClick="{{pickA${i}}}">${a}</button>`).join('')}</div></div></div>
<sc-for list="{{groups}}" as="g" hint-placeholder-count="3"><section class="group flist"><h2>{{g.name}}</h2><ul class="feats"><sc-for list="{{g.rows}}" as="r" hint-placeholder-count="6"><li class="{{r.cls}}"><i title="{{r.says}}"></i><strong>{{r.t}}<b class="sr">. {{r.says}}</b></strong><sc-if value="{{r.cmd}}" hint-placeholder-val="{{ true }}"><code>{{r.cmd}}</code></sc-if><sc-if value="{{r.why}}" hint-placeholder-val="{{ false }}"><span class="why">{{r.why}}</span></sc-if></li></sc-for></ul></section></sc-for>
<sc-if value="{{empty}}" hint-placeholder-val="{{ false }}"><div class="none"><button class="btn line" type="button" onClick="{{reset}}">Show every feature</button></div></sc-if>
</div></main>`,
};
