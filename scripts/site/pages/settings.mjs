// Site settings: reading, look and movement, plus export, import and reset. settings.js saves them.
import { t, esc } from '../lib/html.mjs';
import { searchBox } from '../lib/search-box.mjs';

const seg = (key, name, options) => `<div class="switch" role="group" aria-label="${name}">${options.map(([v, text]) => `<button type="button" data-pick="${key}" data-value="${v}" aria-pressed="false">${text}</button>`).join('')}</div>`;
const toggle = (key, name) => `<button class="onoff" type="button" role="switch" data-switch="${key}" aria-label="${name}" aria-checked="false"></button>`;
const INKS = [['#0b57d0', 'Blue 藍'], ['#0b6e63', 'Teal 藍綠'], ['#4b45c6', 'Indigo 靛藍'], ['#b0460a', 'Orange 橙']];

const GROUPS = [
  ['reading', 'Reading', '閱讀', [
    ['Language', '語言', 'Applies to every page. Commands and names stay as they are, and guide text is English for now.', '套用到每一頁。指令同名稱唔會譯，指南內文暫時係英文。', seg('lang', 'Language 語言', [['en', 'English'], ['yue', '廣東話'], ['both', '雙語 Both']])],
    ['Text size', '字體大細', 'Makes everything on the page larger, not only the text.', '成頁一齊放大，唔淨係啲字。', seg('size', 'Text size 字體大細', [['100', '100%'], ['115', '115%'], ['130', '130%']])],
  ]],
  ['look', 'Look', '外觀', [
    ['Theme', '主題', 'Automatic follows your device.', '自動即係跟你部機。', seg('theme', 'Theme 主題', [['auto', t('Automatic', '自動')], ['light', t('Light', '淺色')], ['dark', t('Dark', '深色')]])],
    ['Colour', '顏色', 'The colour of links, buttons and the first peer.', '連結、按鈕同第一個同伴嘅顏色。', `<div class="inks" role="group" aria-label="Colour 顏色">${INKS.map(([c, n]) => `<button type="button" data-pick="accent" data-value="${c}" aria-label="${n}" aria-pressed="false"><i style="background: ${c}"></i></button>`).join('')}</div>`],
    ['Plain look', '樸素外觀', 'System fonts, square corners and no shadows.', '用系統字體，方角，冇陰影。', toggle('plain', 'Plain look 樸素外觀')],
  ]],
  ['movement', 'Movement', '動態', [
    ['Motion', '動畫', 'The travelling patch and small transitions. Always off when your device asks for less motion.', '沿住條線行嘅補丁同細微轉場。部機要求減少動態嗰陣一定會停。', toggle('motion', 'Motion 動畫')],
  ]],
];

// The pages shared with the app. site/personal.mjs draws them on this page.
const SHARED = [['settings', 'settings/access', 'Personal settings', '個人設定'], ['appearance', 'appearance', 'Appearance', '外觀'], ['locks', 'locks', 'Locks', '鎖'], ['meter', 'meter', 'Codex reset meter', 'Codex 重置計'],
  ['questions', 'questions', 'Questions', '問題'], ['changelog', 'changelog', 'Changelog', '更新記錄'], ['tickets', 'tickets', 'Support tickets', '支援單'], ['history', 'history', 'History', '歷史']];

export function settingsPage() {
  return () => ({
    scripts: ['settings.js', 'search.js'],
    body: `<div class="wrap"><nav class="jump shared-nav" aria-label="More for you" data-yue-aria-label="更多設定"><a class="btn line slim" href="#main" data-first>${t('Site settings', '網站設定')}</a>${SHARED.map(([id, path, en, yue]) => `<a class="btn line slim" href="#/${path}" data-shared-link="${id}">${t(en, yue)}</a>`).join('')}</nav>
<section data-personal hidden><div class="companion shared-page"></div></section>
<div data-site-settings><div class="head-page"><h1 class="page">${t('Site settings', '網站設定')}</h1>
<p class="lead">${t('For this website only. The app has its own settings. Choices stay in this browser and nothing is sent anywhere.', '只係關呢個網站事，個程式有自己嘅設定。所有選擇留喺呢個瀏覽器，唔會送去邊。')}</p>
${searchBox('Search the settings', 'colour, motion, 語言', '搜尋設定', '顏色、動畫、語言')}</div>
<div id="results" data-mode="rows" data-noun="setting">
${GROUPS.map(([id, en, yue, rows]) => `<section class="group" data-area="${id}"><div><h2>${t(en, yue)}</h2></div><ul class="set">${rows.map(([n, ny, h, hy, control]) => `<li data-text="${esc(`${n} ${ny} ${h} ${hy}`)}"><div><h3>${t(n, ny)}</h3><p>${t(h, hy)}</p></div>${control}</li>`).join('')}</ul></section>`).join('\n')}
<p class="none" hidden><button class="btn line" type="button" data-reset>${t('Show every setting', '顯示全部設定')}</button></p></div>
<div class="files-row"><button class="btn line" type="button" data-export>${t('Export settings', '匯出設定')}</button>
<label class="btn line" tabindex="0" data-import-label>${t('Import settings', '匯入設定')}<input type="file" accept="application/json,.json" data-import class="sr" tabindex="-1"></label>
<button class="btn line" type="button" data-wipe>${t('Reset everything', '全部還原')}</button></div>
<p class="small muted" role="status" data-said></p></div></div>`,
  });
}
