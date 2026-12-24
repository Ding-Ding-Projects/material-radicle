// The panel that opens beside the thing being restyled.
import { html, nothing, TemplateResult } from 'lit';
import { openPanel } from './panel';
import { appearance, cleanRule, cleanStyle, selectorFor, nameOf, PROPERTIES, STATES, State, Style, Rule, UNSUPPORTED, BLENDS, Layer, Property } from './appearance';
import { openPicker } from './picker';
import { parseColor, contrast } from './color';
import { lockedAppearance, openLockWizard, promptUnlock } from './locks';
import { download } from '../exports';
import { tp } from '../i18n';
import { record, toast } from '../ui';

let clipboard: Style | null = null;
export const resetAllAppearance = () => { appearance.update((a) => ({ ...a, rules: [] })); record('appearance', 'reset every element'); };

export function openAppearanceEditor(target: Element): void {
  const selector = selectorFor(target);
  const page = target.closest('main') ? document.documentElement.dataset.page || '*' : '*';
  editRule(selector, page, nameOf(target), target);
}

export function editRule(selector: string, page: string, name: string, anchor: Element | null): void {
  let state: State = 'default';
  const undo: string[] = [], redo: string[] = [];
  let presetName = '';
  const find = () => appearance.get().rules.find((r) => r.selector === selector && r.page === page);
  const current = (): Rule => find() ?? { selector, page, name, values: {}, layers: [] };
  const write = (next: Rule) => {
    const empty = !Object.keys(next.values).length && !next.layers.length;
    appearance.update((a) => ({ ...a, rules: [...a.rules.filter((r) => !(r.selector === selector && r.page === page)), ...(empty ? [] : [next])] }));
    panel.redraw();
  };
  const change = (make: (r: Rule) => Rule, what: string) => {
    const before = current();
    const next = cleanRule(make(structuredClone(before)));
    // A locked value stays as it was through paste, presets, imports and resets made here.
    if (next) for (const s of STATES) for (const p of PROPERTIES) {
      if (!lockedAppearance(`${selector}::${p.id}`)) continue;
      const kept = before.values[s]?.[p.id];
      const set = { ...(next.values[s] ?? {}) };
      if (kept === undefined) delete set[p.id]; else set[p.id] = kept;
      next.values[s] = set;
    }
    if (!next) { toast(tp('This element cannot be restyled.', '呢件嘢改唔到樣。'), { tone: 'error' }); return; }
    undo.push(JSON.stringify(before)); redo.length = 0;
    write(next); record('appearance', `${name}: ${what}`);
  };
  const step = (from: string[], to: string[]) => { const last = from.pop(); if (!last) return; to.push(JSON.stringify(current())); write(JSON.parse(last)); };
  const setValue = (id: string, value: string) => change((r) => {
    const set = { ...(r.values[state] ?? {}) };
    if (value === '') delete set[id]; else set[id] = value;
    return { ...r, values: { ...r.values, [state]: set } };
  }, `${id} ${value || 'reset'}`);
  const layer = (i: number, patch: Partial<Layer>) => change((r) => ({ ...r, layers: r.layers.map((l, j) => (j === i ? { ...l, ...patch } : l)) }), 'layer');

  const control = (p: Property, value: string): TemplateResult => {
    const label = tp(p.en, p.yue);
    const lockKey = `${selector}::${p.id}`;
    if (lockedAppearance(lockKey)) return html`<div class="prop-row"><span>${label}</span><button class="plain-btn" @click=${(e: Event) => promptUnlock(lockedAppearance(lockKey)!, e.currentTarget as HTMLElement, () => panel.redraw())}>🔒 ${tp('Locked, unlock', '鎖咗，開鎖')}</button></div>`;
    const lock = html`<button class="panel-btn" aria-label=${`${tp('Lock this value', '鎖住呢個值')}: ${label}`} @click=${(e: Event) => openLockWizard({ selector: lockKey, page, name: `${name}: ${label}`, kind: 'appearance' }, e.currentTarget as HTMLElement, () => panel.redraw())}>🔓</button>`;
    const reset = value ? html`<button class="panel-btn" aria-label=${`${tp('Reset', '還原')}: ${label}`} @click=${() => setValue(p.id, '')}>↺</button>` : nothing;
    const field = p.kind === 'flag' ? html`<input type="checkbox" aria-label=${label} .checked=${value === 'on'} @change=${(e: Event) => setValue(p.id, (e.target as HTMLInputElement).checked ? 'on' : '')}>`
      : p.kind === 'choice' ? html`<select aria-label=${label} @change=${(e: Event) => setValue(p.id, (e.target as HTMLSelectElement).value)}><option value="" ?selected=${!value}>${tp('Unchanged', '唔改')}</option>${p.options!.map((o) => html`<option value=${o} ?selected=${o === value}>${o.replace('mr-el-', '').replace(/"/g, '')}</option>`)}</select>`
      : p.kind === 'colour' ? html`<button class="plain-btn" @click=${(e: Event) => openPicker({ title: `${label}: ${name}`, value: value || '#5b5bd6', alpha: true, onPick: (v) => setValue(p.id, v), onReset: () => setValue(p.id, ''), anchor: e.currentTarget as Element })}><span class="colour-chip" style=${`background:${value || 'transparent'}`}></span> ${value || tp('Choose', '揀色')}</button>`
      : html`<input type="number" aria-label=${label} min=${p.min!} max=${p.max!} step=${p.step!} .value=${value} @change=${(e: Event) => setValue(p.id, (e.target as HTMLInputElement).value)}>`;
    return html`<div class="prop-row"><span>${label}</span>${field}${reset}${lock}</div>`;
  };

  const warning = (set: Record<string, string>) => {
    if (!set.colour) return nothing;
    const behind = parseColor(set.background ?? set.highlight ?? '') ?? parseColor(getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-surface').trim() || '#ffffff');
    const fg = parseColor(set.colour);
    if (!fg || !behind) return nothing;
    const r = contrast(fg.color, behind.color);
    return r < 4.5 ? html`<p class="regex-error" role="alert">${tp(`Contrast is ${r.toFixed(2)}:1, below the 4.5:1 that text needs.`, `對比度得 ${r.toFixed(2)}:1，低過文字要嘅 4.5:1。`)}</p>` : nothing;
  };

  const groups: [Property['group'], string][] = [['type', tp('Text', '文字')], ['colour', tp('Colour', '顏色')], ['box', tp('Shape and space', '形狀同留白')], ['effect', tp('Effects', '效果')], ['motion', tp('Animation and transition', '動畫同轉場')]];
  const stateName: Record<State, string> = { default: tp('Normal', '平時'), hover: tp('Hover', '指住'), focus: tp('Keyboard focus', '鍵盤焦點'), active: tp('Pressed', '撳緊'), disabled: tp('Disabled', '停用') };

  const panel = openPanel('appearance', () => `${tp('Appearance of', '外觀')} “${name}”`, () => {
    const rule = current();
    const set = rule.values[state] ?? {};
    return html`<div class="chip-row" role="group" aria-label=${tp('State being edited', '改緊邊個狀態')}>${STATES.map((s) => html`<button class="plain-btn" aria-pressed=${String(s === state)} @click=${() => { state = s; panel.redraw(); }}>${stateName[s]}${rule.values[s] ? ' •' : ''}</button>`)}</div>
      <div class="row"><button class="plain-btn" ?disabled=${!undo.length} @click=${() => step(undo, redo)}>${tp('Undo', '復原')}</button><button class="plain-btn" ?disabled=${!redo.length} @click=${() => step(redo, undo)}>${tp('Redo', '重做')}</button>
        <button class="plain-btn" @click=${() => { clipboard = { values: rule.values, layers: rule.layers }; panel.redraw(); }}>${tp('Copy style', '抄樣式')}</button>
        <button class="plain-btn" ?disabled=${!clipboard} @click=${() => change((r) => ({ ...r, ...cleanStyle(clipboard) }), 'paste style')}>${tp('Paste style', '貼樣式')}</button>
        <button class="plain-btn" @click=${() => change((r) => ({ ...r, values: { ...r.values, [state]: {} } }), `reset ${state}`)}>${tp('Reset this state', '還原呢個狀態')}</button>
        <button class="plain-btn" @click=${() => change((r) => ({ ...r, values: {}, layers: [] }), 'reset element')}>${tp('Reset element', '還原呢件嘢')}</button></div>
      ${warning(set)}
      ${groups.map(([g, title]) => html`<details ?open=${g === 'type'}><summary>${title}</summary>${PROPERTIES.filter((p) => p.group === g).map((p) => control(p, set[p.id] ?? ''))}
        ${g === 'motion' ? html`<a href="#/animation">${tp('Timing for whole kinds is in the animation editor', '成類嘢嘅時間喺動畫編輯器')}</a>` : nothing}</details>`)}
      <details><summary>${tp('Layers', '圖層')} (${rule.layers.length})</summary>${rule.layers.map((l, i) => html`<div class="layer-row">
        <label><input type="checkbox" .checked=${l.on} @change=${(e: Event) => layer(i, { on: (e.target as HTMLInputElement).checked })}> ${tp('Show', '顯示')} ${i + 1}</label>
        <input type="color" aria-label=${tp('From colour', '起始色')} .value=${l.from.slice(0, 7)} @change=${(e: Event) => layer(i, { from: (e.target as HTMLInputElement).value })}>
        <input type="color" aria-label=${tp('To colour', '結束色')} .value=${l.to.slice(0, 7)} @change=${(e: Event) => layer(i, { to: (e.target as HTMLInputElement).value })}>
        <label>${tp('Angle', '角度')}<input type="number" min="0" max="360" .value=${String(l.angle)} @change=${(e: Event) => layer(i, { angle: +(e.target as HTMLInputElement).value })}></label>
        <label>${tp('Opacity', '不透明度')}<input type="number" min="0" max="100" .value=${String(l.opacity)} @change=${(e: Event) => layer(i, { opacity: +(e.target as HTMLInputElement).value })}></label>
        <select aria-label=${tp('Blend', '混合模式')} @change=${(e: Event) => layer(i, { blend: (e.target as HTMLSelectElement).value as Layer['blend'] })}>${BLENDS.map((b) => html`<option ?selected=${b === l.blend}>${b}</option>`)}</select>
        <button class="panel-btn" ?disabled=${i === 0} aria-label=${tp('Move layer up', '圖層上移')} @click=${() => change((r) => { [r.layers[i - 1], r.layers[i]] = [r.layers[i], r.layers[i - 1]]; return r; }, 'reorder')}>↑</button>
        <button class="panel-btn" aria-label=${tp('Delete layer', '刪除圖層')} @click=${() => change((r) => ({ ...r, layers: r.layers.filter((_, j) => j !== i) }), 'delete layer')}>×</button></div>`)}
        <button class="plain-btn" ?disabled=${rule.layers.length >= 8} @click=${() => change((r) => ({ ...r, layers: [{ on: true, from: '#5b5bd6', to: '#00a0a0', angle: 135, opacity: 40, blend: 'normal' }, ...r.layers] }), 'add layer')}>${tp('Add a gradient layer', '加漸變圖層')}</button></details>
      <details><summary>${tp('Presets and files', '預設同檔案')}</summary>
        <label class="plain-field">${tp('Name', '名')}<input .value=${presetName} @input=${(e: Event) => { presetName = (e.target as HTMLInputElement).value; }}></label>
        <div class="row"><button class="plain-btn" @click=${() => { if (!presetName.trim()) return; appearance.update((a) => ({ ...a, presets: [...a.presets.filter((p) => p.name !== presetName.trim()), { name: presetName.trim(), style: { values: rule.values, layers: rule.layers } }] })); panel.redraw(); }}>${tp('Save as preset', '存做預設')}</button>
          ${appearance.get().presets.map((p) => html`<button class="plain-btn" @click=${() => change((r) => ({ ...r, ...cleanStyle(p.style) }), `preset ${p.name}`)}>${p.name}</button>`)}</div>
        <div class="row"><button class="plain-btn" @click=${() => download('element-style.json', JSON.stringify({ format: 'material-radicle-style', version: 1, style: { values: rule.values, layers: rule.layers } }, null, 2), 'application/json')}>${tp('Export', '匯出')}</button>
          <label class="file-btn">${tp('Import', '匯入')}<input type="file" accept=".json,application/json" @change=${async (e: Event) => {
            const file = (e.target as HTMLInputElement).files?.[0];
            if (!file || file.size > 64 * 1024) return;
            try { const raw = JSON.parse(await file.text()); if (raw.format !== 'material-radicle-style' || raw.version !== 1) throw new Error(); change((r) => ({ ...r, ...cleanStyle(raw.style) }), 'import'); }
            catch { toast(tp('That file is not a style file.', '嗰個唔係樣式檔。'), { tone: 'error' }); }
          }}></label></div></details>
      <details><summary>${tp('What this editor cannot do', '呢個編輯器做唔到嘅嘢')}</summary><ul>${UNSUPPORTED.map(([en, why, yue, whyYue]) => html`<li><strong>${tp(en, yue)}</strong>: ${tp(why, whyYue)}</li>`)}</ul></details>`;
  }, { anchor, width: 400, height: 560 });
}
