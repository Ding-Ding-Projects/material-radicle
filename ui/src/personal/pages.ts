// The Appearance page (app mark, accent, edited elements, the two looks) and the Locks page.
import { nothing, TemplateResult } from 'lit';
import { html } from '../words';
import { settings, defaults } from '../settings';
import { pageHeader, card, empty } from '../views/parts';
import { newSearch, searchBox, filterBy } from '../regex/search-box';
import { tp } from '../i18n';
import { record, toast, confirm, formatTime } from '../ui';
import { appearance } from './appearance';
import { editRule, resetAllAppearance } from './appearance-editor';
import { openPicker, rainbowStore } from './picker';
import { logoStore, logoSrc, markSrc, MARKS, readLogo, applyLogo, shippedLogo } from './logo';
import { locks, isUnlocked, lockAgain, promptUnlock, removeAfterAsking, describePolicy, durationName, TOY_NOTE } from './locks';

const ruleSearch = newSearch();
const lockSearch = newSearch();
let logoNote = '';
let memory: { at: number; text: string } | null = null;

function setLogo(src: string, update: () => void): void {
  logoStore.set({ src });
  record('appearance', src ? 'app mark changed' : 'app mark reset');
  applyLogo();
  update();
}

/** Script memory as this browser reports it. Nothing is estimated. */
export function measureMemory(): string {
  const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  return m
    ? `${(m.usedJSHeapSize / 1048576).toFixed(1)} MiB`
    : tp('This browser does not report memory use.', '呢個瀏覽器唔會報記憶體用量。');
}

export function appearanceView(update: () => void): TemplateResult {
  const s = settings.get();
  const rules = appearance.get().rules;
  const found = filterBy(ruleSearch, rules, (r) => `${r.name} ${r.page} ${r.selector}`, update);
  const current = logoStore.get().src;
  return html`${pageHeader(tp('Appearance', '外觀'), tp('Your own colours and mark. Right-click anything to change just that thing.', '自己揀顏色同標誌。喺任何嘢按右鍵就可以淨係改嗰樣。'))}
    ${card(html`<h2 class="md-typescale-title-large">${tp('App mark', '程式標誌')}</h2>
      <div class="marks" role="group" aria-label=${tp('Ready marks', '現成標誌')}>${MARKS.map(([colour, shape]) => { const src = markSrc(colour, shape); return html`<button class="mark" aria-pressed=${String(src === current)} aria-label=${colour ? `${tp('Mark', '標誌')} ${shape}` : tp('The mark the app came with', '原裝標誌')} @click=${() => setLogo(src, update)}><img alt="" width="40" height="40" src=${src || shippedLogo()}></button>`; })}</div>
      <div class="row"><label class="file-btn">${tp('Use your own picture', '用自己張圖')}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" @change=${async (e: Event) => {
        const input = e.target as HTMLInputElement, f = input.files?.[0];
        input.value = '';
        if (!f) return;
        const r = await readLogo(f);
        logoNote = 'error' in r ? r.error : '';
        if ('src' in r) setLogo(r.src, update); else update();
      }}></label><img class="mark-now" alt=${tp('The mark in use', '用緊嘅標誌')} width="32" height="32" src=${logoSrc()}></div>
      <p class="regex-error" role="status">${logoNote}</p>
      <p class="help">${tp('The picture is cropped to a square and stays on this computer. The installed app keeps its own icon.', '張圖會裁成正方形，只留喺呢部機。裝好個程式嘅圖示唔會變。')}</p>`)}
    ${card(html`<h2 class="md-typescale-title-large">${tp('Accent colour', '主色')}</h2>
      <div class="row"><span class="colour-chip" style=${`background:${s.seedColor}`}></span><code>${s.seedColor}</code>
        <button class="plain-btn" @click=${(e: Event) => openPicker({ title: tp('Accent colour', '主色'), value: s.seedColor, rainbow: true, anchor: e.currentTarget as Element, onPick: (hex) => { settings.set({ seedColor: hex }); record('setting', 'theme colour'); update(); }, onReset: () => { settings.set({ seedColor: defaults.seedColor }); rainbowStore.reset(); update(); } })}>${tp('Open the colour picker', '打開揀色器')}</button></div>`)}
    ${card(html`<h2 class="md-typescale-title-large">${tp('Edited elements', '改過嘅元件')} (${rules.length})</h2>
      ${rules.length ? html`${searchBox({ label: tp('Search edited elements', '搜尋改過嘅元件'), state: ruleSearch, onChange: update })}
        <ul class="personal-list">${found.items.map((r) => html`<li><div class="grow"><strong>${r.name}</strong><span class="help">${r.page === '*' ? tp('Every page', '每一頁') : r.page}</span></div>
          <button class="plain-btn" @click=${(e: Event) => editRule(r.selector, r.page, r.name, e.currentTarget as Element)}>${tp('Edit', '修改')}</button>
          <button class="plain-btn" @click=${() => { appearance.update((a) => ({ ...a, rules: a.rules.filter((x) => !(x.selector === r.selector && x.page === r.page)) })); record('appearance', `reset ${r.name}`); update(); }}>${tp('Reset', '還原')}</button></li>`)}</ul>
        <div class="row"><button class="plain-btn" @click=${async () => { if (await confirm(tp('Reset every element', '還原所有元件'), tp('Every edited element goes back to the app look. Saved presets stay.', '所有改過嘅元件會變返原本。儲低嘅樣式會留低。'), tp('Reset all', '全部還原'))) { resetAllAppearance(); update(); } }}>${tp('Reset all', '全部還原')}</button></div>`
        : empty(tp('Nothing is edited yet. Right-click anything and choose Edit appearance.', '仲未改過嘢。喺任何嘢按右鍵，揀「改外觀」。'), 'palette')}`)}
    ${card(html`<h2 class="md-typescale-title-large">${tp('Modern look and plain look', '新款外觀同樸素外觀')}</h2>
      <p>${tp('The plain look drops the custom styles and motion and keeps every feature.', '樸素外觀會拎走自訂樣式同動畫，功能一樣都唔少。')}</p>
      <div class="row"><button class="plain-btn" @click=${() => { settings.set({ look: s.look === 'plain' ? 'modern' : 'plain' }); record('setting', 'look'); memory = null; update(); }}>${s.look === 'plain' ? tp('Switch to the modern look', '轉新款外觀') : tp('Switch to the plain look', '轉樸素外觀')}</button>
        <button class="plain-btn" @click=${() => { memory = { at: Date.now(), text: measureMemory() }; update(); }}>${tp('Measure memory now', '而家量記憶體')}</button></div>
      <p role="status" class="help">${memory ? `${s.look === 'plain' ? tp('Plain look', '樸素外觀') : tp('Modern look', '新款外觀')}: ${memory.text} · ${formatTime(memory.at)}` : ''}</p>`)}`;
}

export function locksView(update: () => void): TemplateResult {
  const all = locks();
  const found = filterBy(lockSearch, all, (l) => `${l.name} ${l.page} ${describePolicy(l.policy)}`, update);
  return html`${pageHeader(tp('Locks', '鎖'), tp('Every toy lock in one place. Right-click anything to lock it.', '所有玩具鎖都喺度。喺任何嘢按右鍵就可以鎖住佢。'))}
    ${card(html`<p class="toy-note">${TOY_NOTE()}</p>
      ${all.length ? html`${searchBox({ label: tp('Search locks', '搜尋鎖'), state: lockSearch, onChange: update })}
        <ul class="personal-list">${found.items.map((l) => html`<li><div class="grow"><strong>${l.name}</strong><span class="help">${describePolicy(l.policy)} · ${durationName(l.duration)}</span></div>
          <span class="badge" role="status">${isUnlocked(l.id) ? tp('Open', '開咗') : tp('Locked', '鎖住')}</span>
          ${isUnlocked(l.id) ? html`<button class="plain-btn" @click=${() => { lockAgain(l.id); update(); }}>${tp('Lock again', '再鎖')}</button>`
            : html`<button class="plain-btn" @click=${(e: Event) => promptUnlock(l, e.currentTarget as Element, update)}>${tp('Unlock', '開鎖')}</button>`}
          <button class="plain-btn" @click=${() => void removeAfterAsking(l).then(() => { update(); toast(tp(`${locks().length} locks now`, `而家有 ${locks().length} 把鎖`)); })}>${tp('Remove', '移除')}</button></li>`)}</ul>`
        : empty(tp('No locks. Right-click a button or a panel and choose Lock.', '仲未有鎖。喺按鈕或者面板按右鍵，揀「鎖住」。'), 'lock')}
      <p><a href="#/tickets">${tp('Locked out? Open Support Tickets', '俾自己鎖住咗？去支援單')}</a></p>`)}`;
}
