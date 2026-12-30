// The first page on a phone with no host yet: what the app needs, and what works without it.
import { nothing, type TemplateResult } from 'lit';
import { html } from '../../ui/src/words';
import { tp } from '../../ui/src/i18n';
import { select } from '../../ui/src/c';
import { settings } from '../../ui/src/settings';
import { look, PUBLIC_SERVERS } from '../../ui/src/views/explore';
import { big, rows } from './parts.ts';

export function startPage(draw: () => void): TemplateResult {
  const s = settings.get();
  return html`<div class="phone-page"><div class="phone-hero">${html`<img class="phone-logo" src="./icon.svg" alt="" width="88" height="88">`}<h1>${tp('Your code, on your own host', '你嘅程式碼，喺你自己嘅主機')}</h1><p>${tp('This phone talks to a Material Radicle host that you run. Radicle itself runs there.', '呢部電話同你自己開嘅 Material Radicle 主機傾偈。Radicle 就喺嗰度行。')}</p></div>
    ${big(tp('Connect to my host', '連去我部主機'), () => { location.hash = '#/connect'; }, { icon: 'lan', shine: true })}
    ${big(tp('Look around first', '四圍睇吓先'), () => look(PUBLIC_SERVERS[0].url), { icon: 'travel_explore', tonal: true })}
    <h2 class="phone-group">${tp('Without a host', '冇主機都得')}</h2>
    ${rows([
      { icon: 'lock', title: tp('Storage', '儲存'), detail: tp('Your own files, encrypted on this phone', '自己嘅檔案，喺呢部電話加密'), href: '#/my-storage' },
      { icon: 'handyman', title: tp('Tools', '工具'), detail: tp('Convert files, edit JSON, draw', '轉檔案、改 JSON、畫嘢'), href: '#/tools' },
      { icon: 'science', title: tp('Try it with sample data', '用樣本試吓'), detail: tp('Nothing is real and nothing is changed', '乜都唔係真，乜都唔會改'), on: () => { settings.set({ demo: true }); draw(); } },
    ])}
    <h2 class="phone-group">${tp('No host yet?', '仲未有主機？')}</h2>
    ${rows([{ icon: 'dns', title: tp('Set one up on a computer', '喺電腦開一部'), detail: tp('The Windows and Linux apps make one for you', 'Windows 同 Linux 版會幫你開'), href: 'https://ding-ding-projects.github.io/material-radicle/' }])}
    <h2 class="phone-group">${tp('How it looks and speaks', '個樣同語言')}</h2>
    <div class="phone-panel">${select(tp('Language', '語言'), s.language, [['en', 'English'], ['yue', '廣東話'], ['both', 'Both · 雙語']], (v) => settings.set({ language: v as typeof s.language }))}
      ${select(tp('Look', '個樣'), s.look, [['modern', tp('Modern', '新款')], ['plain', tp('Plain, uses less memory', '簡單，慳記憶體')]], (v) => settings.set({ look: v as typeof s.look }))}</div>${nothing}</div>`;
}
