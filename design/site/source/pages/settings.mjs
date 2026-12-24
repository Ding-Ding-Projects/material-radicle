import { icon } from '../parts.mjs';
import { searchBox, searchMethods, searchState, searchVals } from '../search.mjs';

// [key, group, English, Cantonese, English help, Cantonese help]
const ROWS = [
  ['lang', 0, 'Language', '語言', 'Applies to every page. Commands and names stay as they are.', '套用到每一頁。指令同名稱唔會譯。'],
  ['size', 0, 'Text size', '字體大細', 'Makes everything on the page larger, not only the text.', '成頁一齊放大，唔淨係啲字。'],
  ['theme', 1, 'Theme', '主題', 'Automatic follows your device.', '自動即係跟你部機。'],
  ['accent', 1, 'Colour', '顏色', 'The colour of links, buttons and the first peer.', '連結、按鈕同第一個 peer 嘅顏色。'],
  ['plain', 1, 'Plain look', '簡樸外觀', 'System fonts, square corners and no shadows.', '用系統字體，方角，冇陰影。'],
  ['motion', 2, 'Motion', '動畫', 'The travelling patch and small transitions. Always off when your device asks for less motion.', '個 patch 沿住條線走，同埋細微轉場。部機要求減少動態嗰陣一定會停。'],
];
const GROUPS = [['Reading', '閱讀'], ['Look', '外觀'], ['Movement', '動態']];
const LANGS = ['English', '廣東話', 'English + 廣東話'], THEMES = [['Automatic', '自動'], ['Light', '淺色'], ['Dark', '深色']], SIZES = ['100%', '115%', '130%'], INKS = [['#4b45c6', 'Indigo'], ['#0b6a61', 'Teal'], ['#b0460a', 'Orange'], ['#1f5fae', 'Blue']];
const START = "lang: 0, size: 0, theme: 0, ink: 0, plain: false, moves: true";
const seg = (key, labels, name) => `<div class="switch" role="group" aria-label="${name}">${labels.map((l, i) => `<button type="button" aria-pressed="{{${key}${i}}}" onClick="{{set_${key}${i}}}">${l}</button>`).join('')}</div>`;
const pick = (key, n) => Array.from({ length: n }, (_, i) => `${key}${i}: s.${key} === ${i}, set_${key}${i}: () => this.setState({ ${key}: ${i} }),`).join(' ');
const control = {
  lang: seg('lang', LANGS, 'Language'), size: seg('size', SIZES, 'Text size'), theme: seg('theme', THEMES.map((_, i) => `{{themeName${i}}}`), 'Theme'),
  accent: `<div class="inks" role="group" aria-label="Colour">${INKS.map(([c, n], i) => `<button type="button" aria-label="${n}" aria-pressed="{{ink${i}}}" onClick="{{set_ink${i}}}"><i style="background: ${c}"></i></button>`).join('')}</div>`,
  plain: '<button class="onoff" type="button" role="switch" aria-label="Plain look" aria-checked="{{plain}}" onClick="{{flipPlain}}"></button>',
  motion: '<button class="onoff" type="button" role="switch" aria-label="Motion" aria-checked="{{moves}}" onClick="{{flipMoves}}"></button>',
};

export const settings = {
  title: 'Site settings: Material Radicle', current: 'Settings',
  state: `${searchState}, sys: false, ${START}`,
  mount: "this.night = matchMedia('(prefers-color-scheme: dark)'); this.onNight = () => this.setState({ sys: this.night.matches }); this.night.addEventListener('change', this.onNight); this.onNight();",
  methods: searchMethods,
  vals: `...(() => {
const find = this.finder();
const say = (en, zh, gap = ' ') => (s.lang === 0 ? en : s.lang === 1 ? zh : en + gap + zh);
const rows = ${JSON.stringify(ROWS)}.map(([key, g, en, zh, he, hz]) => ({ key, g, name: say(en, zh), help: say(he, hz, '\\n'), show: find.test([en, zh, he, hz].join(' ')) }));
const shown = rows.filter((r) => r.show);
const isDark = s.theme === 2 || (s.theme === 0 && s.sys) || !!p.dark;
const out = {};
rows.forEach((r) => { out['show_' + r.key] = r.show; out['name_' + r.key] = r.name; out['help_' + r.key] = r.help; });
${JSON.stringify(GROUPS)}.forEach(([en, zh], i) => { out['group' + i] = say(en, zh); out['has' + i] = shown.some((r) => r.g === i); });
${JSON.stringify(THEMES)}.forEach(([en, zh], i) => { out['themeName' + i] = say(en, zh); });
const changed = s.lang || s.size || s.theme || s.ink || s.plain || !s.moves;
return { ...out,
heading: say('Site settings', '網站設定'), intro: say('For this website only. The app has its own settings.', '只係關呢個網站事。個 app 有自己嘅設定。', '\\n'),
resetLabel: say('Reset everything', '全部還原'), unchanged: !changed,
accent: s.ink ? ${JSON.stringify(INKS.map((c) => c[0]))}[s.ink] : (p.accent ?? '#4b45c6'),
rootClass: 'mr' + (isDark ? ' dark' : '') + (s.plain ? ' plain' : '') + (moving && s.moves ? '' : ' still'),
scale: 'zoom: ' + [1, 1.15, 1.3][s.size],
${searchVals('shown.length', 'setting', 'Saved in this browser. Nothing is sent anywhere.')} };
})(),
${pick('lang', 3)} ${pick('size', 3)} ${pick('theme', 3)} ${pick('ink', 4)}
plain: s.plain, flipPlain: () => this.setState({ plain: !this.state.plain }), moves: s.moves, flipMoves: () => this.setState({ moves: !this.state.moves }),
resetAll: () => this.setState({ ${START} }),`,
  body: `
<main style="{{scale}}"><div class="wrap">
<div class="head-page"><h1 class="page">{{heading}}</h1><p class="lead">{{intro}}</p>${searchBox('Search the settings', 'Search the settings')}</div>
${GROUPS.map((_, g) => `<sc-if value="{{has${g}}}" hint-placeholder-val="{{ true }}"><section class="group"><div><h2>{{group${g}}}</h2></div><ul class="set">${ROWS.filter((r) => r[1] === g).map(([k]) => `<sc-if value="{{show_${k}}}" hint-placeholder-val="{{ true }}"><li><div><h3>{{name_${k}}}</h3><p>{{help_${k}}}</p></div>${control[k]}</li></sc-if>`).join('')}</ul></section></sc-if>`).join('')}
<div style="padding-bottom: clamp(56px, 6cqi, 96px)"><button class="btn line" type="button" disabled="{{unchanged}}" onClick="{{resetAll}}">{{resetLabel}}</button></div>
</div></main>`,
};
