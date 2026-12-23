// "Words the app uses": the choice, an example in both wordings and the table of changes. This file
// shows both sets of words on purpose, so it uses Lit's own html and is skipped by the word scan.
import { html, nothing, TemplateResult } from 'lit';
import { settings } from '../settings';
import { t } from '../i18n';
import { history } from '../history';
import { sound, toast } from '../ui';
import { WordsMode } from '../words';

let switched: { from: WordsMode; to: WordsMode } | undefined;
let exampleLang: 'en' | 'zh' | undefined;

function apply(to: WordsMode): void {
  settings.set({ words: to });
  history.add('setting', `words: ${to}`);
  sound('toggle');
}

/** Switches from outside the settings page, with a message that can put it back. */
export function switchWords(to: WordsMode): void {
  const from = settings.get().words;
  if (from === to) return;
  apply(to);
  toast(t(`words.on.${to}`), { action: t('words.undo'), onAction: () => apply(from), timeout: 10000 });
}

function choices(current: WordsMode, pick: (w: WordsMode) => void, group: string): TemplateResult {
  return html`<div class="words-choices" role="radiogroup" aria-label=${t('words.title')}>${(['radicle', 'github'] as const).map((w) => html`<label class="words-choice ${w === current ? 'on' : ''}">
    <input type="radio" name=${group} id="${group}-${w}" value=${w} .checked=${w === current} @change=${() => pick(w)}>
    <span><strong>${t(`words.${w}`)}</strong><small>${t(`words.${w}.help`)}</small></span></label>`)}</div>`;
}

/** Redrawing with new words can rebuild the page, so the keyboard is put back on the choice. */
function refocus(id: string): void {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

const EXAMPLE = {
  radicle: {
    en: { title: 'demo-garden', seed: 'Seed 42', tabs: ['Source', 'Issues', 'Patches'], review: 'accepted revision 2', yes: 'Accept', no: 'Reject', people: 'Delegates' },
    zh: { title: 'demo-garden', seed: '做種 42', tabs: ['原始碼', '議題', '補丁'], review: '接受咗第 2 個修訂', yes: '接受', no: '拒絕', people: '代表' },
  },
  github: {
    en: { title: 'demo-alice / demo-garden', seed: 'Mirror 42', tabs: ['Code', 'Issues', 'Pull requests'], review: 'approved these changes', yes: 'Approve', no: 'Request changes', people: 'Maintainers' },
    zh: { title: 'demo-alice / demo-garden', seed: '鏡像 42', tabs: ['程式碼', '議題', '拉取請求'], review: '批准咗呢啲改動', yes: '批准', no: '要求修改', people: '維護者' },
  },
};

function example(update: () => void): TemplateResult {
  const lang = exampleLang ?? (settings.effective().language === 'yue' && !settings.effective().schoolMode ? 'zh' : 'en');
  return html`<div class="words-example">
    <div class="words-lang" role="group" aria-label=${t('words.compare.language')}>${([['en', 'English'], ['zh', '中文']] as const).map(([v, label]) => html`<button type="button" aria-pressed=${String(v === lang)} @click=${() => { exampleLang = v; update(); }}>${label}</button>`)}</div>
    <div class="words-pair">${(['radicle', 'github'] as const).map((w) => {
      const x = EXAMPLE[w][lang];
      return html`<figure lang=${lang === 'zh' ? 'zh-HK' : 'en'}><figcaption>${t(`words.${w}`)}</figcaption><div class="words-card">
        <p class="words-row"><strong>${x.title}</strong><span class="words-pill">${lang === 'zh' ? '關注' : 'Watch'}</span><span class="words-pill">${x.seed}</span></p>
        <p class="words-row words-tabs">${x.tabs.map((tab, i) => html`<span class=${i === 2 ? 'on' : ''}>${tab}</span>`)}</p>
        <p><strong>demo-bo</strong> ${x.review}</p>
        <p class="words-row"><span class="words-pill">${x.yes}</span><span class="words-pill">${x.no}</span></p>
        <p class="muted">${x.people}: A, B</p></div></figure>`;
    })}</div></div>`;
}

const TABLE: [string, string, string, string][] = [
  ['Seed', 'Mirror', '做種', '鏡像'], ['Patch', 'Pull request', '補丁', '拉取請求'], ['Revision', 'Update', '修訂', '更新'],
  ['Accept, reject', 'Approve, request changes', '接受、拒絕', '批准、要求修改'], ['Delegate', 'Maintainer', '代表', '維護者'],
  ['Threshold', 'Maintainers needed', '門檻', '所需維護者人數'], ['Inbox', 'Notifications', '收件匣', '通知'], ['Node', 'Your server', '節點', '你嘅伺服器'],
  ['Alias, DID', 'Username, account ID', '別名、DID', '用戶名稱、帳戶 ID'], ['Peers of a repository', 'Forks', '倉庫嘅同伴', '分叉'],
];

function table(): TemplateResult {
  const zh = settings.effective().language === 'yue' && !settings.effective().schoolMode;
  return html`<div class="words-table"><table><caption>${t('words.table')}</caption>
    <thead><tr><th scope="col">${t('words.radicle')}</th><th scope="col">${t('words.github')}</th></tr></thead>
    <tbody>${TABLE.map(([a, b, c, d]) => html`<tr><td>${zh ? c : a}</td><th scope="row">${zh ? d : b}</th></tr>`)}</tbody></table>
    <h3>${t('words.never')}</h3><p>${t('words.never.commands')}</p><p>${t('words.never.people')}</p><p>${t('words.never.search')}</p></div>`;
}

/** The settings item. */
export function wordsSetting(current: WordsMode, update: () => void): TemplateResult {
  const pick = (to: WordsMode) => {
    const from = settings.get().words;
    switched = { from, to };
    apply(to);
    update();
    refocus(`words-setting-${to}`);
  };
  return html`<div class="words-setting" data-both-words>
    <h3>${t('words.title')}</h3><p class="help">${t('words.lede')}</p>
    ${switched?.to === current ? html`<div class="words-banner" role="status"><span>${t(`words.on.${current}`)}</span><button type="button" class="words-undo" @click=${() => { const back = switched!.from; switched = undefined; apply(back); update(); refocus(`words-setting-${back}`); }}>${t('words.undo')}</button></div>` : nothing}
    <div class="words-columns"><div>${choices(current, pick, 'words-setting')}<h4>${t('words.compare')}</h4>${example(update)}</div>${table()}</div></div>`;
}

/** The first-run step. */
export function wordsStep(current: WordsMode, update: () => void): TemplateResult {
  return html`<div class="words-setting" data-both-words><p>${t('words.ob.intro')}</p>
    ${choices(current, (to) => { apply(to); update(); refocus(`words-ob-${to}`); }, 'words-ob')}
    ${example(update)}
    <p class="words-note">${t('words.ob.note')}</p><p class="muted">${t('words.ob.later')}</p></div>`;
}
