// The one colour picker: a field, a hue line, opacity, typed values in eleven notations, contrast,
// named colours with search, the screen picker where the browser has one, and the moving rainbow.
import { html, nothing, TemplateResult } from 'lit';
import { createStore, obj, num } from './store';
import { openPanel } from './panel';
import { parseColor, formats, contrast, hsvToRgb, rgbToHsv, toHex, toHex8, NAMED_COLOURS, Rgb } from './color';
import { newSearch, searchBox, filterBy } from '../regex/search-box';
import { tp } from '../i18n';
import { copy, record } from '../ui';

export const RAINBOW_SECONDS = [24, 12, 6, 3];
export const rainbowStore = createStore<{ on: boolean; level: number }>('material-radicle.rainbow.v1', (raw) => ({ on: obj(raw).on === true, level: Math.round(num(obj(raw).level, 1, 4, 2)) }));

export interface PickerOptions { title: string; value: string; onPick: (hex: string) => void; onReset?: () => void; alpha?: boolean; rainbow?: boolean; anchor?: Element | null }

export function openPicker(o: PickerOptions): void {
  let color: Rgb = parseColor(o.value)?.color ?? { r: 0.36, g: 0.36, b: 0.84, a: 1 };
  let [h, s, v] = rgbToHsv(color);
  let typed = '';
  let note = '';
  const search = newSearch();
  const eyedropper = (globalThis as any).EyeDropper as (new () => { open(): Promise<{ sRGBHex: string }> }) | undefined;
  const emit = () => { o.onPick(o.alpha && color.a < 1 ? toHex8(color) : toHex(color)); panel.redraw(); };
  const setHsv = (nh: number, ns: number, nv: number) => { h = nh; s = ns; v = nv; color = hsvToRgb(h, s, v, color.a); typed = ''; note = ''; emit(); };
  const take = (input: string) => {
    typed = input;
    const p = parseColor(input);
    if (!p) { note = tp('That is not a colour in a notation listed below.', '呢個唔係下面任何一種顏色寫法。'); panel.redraw(); return; }
    color = o.alpha ? p.color : { ...p.color, a: 1 };
    [h, s, v] = rgbToHsv(color);
    note = p.clipped ? tp('That colour is outside sRGB. It was moved to the nearest colour this screen can show.', '呢隻色超出 sRGB，已經改做熒幕顯示到嘅最接近顏色。')
      : !o.alpha && p.color.a < 1 ? tp('This setting cannot keep opacity, so it was left out.', '呢個設定存唔到透明度，所以冇收。') : '';
    emit();
  };
  const fieldAt = (e: PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setHsv(h, Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height)));
  };
  const fieldKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    const d = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] } as Record<string, number[]>)[e.key];
    if (!d) return;
    e.preventDefault();
    setHsv(h, Math.min(1, Math.max(0, s + d[0])), Math.min(1, Math.max(0, v + d[1])));
  };
  function body(): TemplateResult {
    const hex = toHex(color);
    const white: Rgb = { r: 1, g: 1, b: 1, a: 1 }, black: Rgb = { r: 0, g: 0, b: 0, a: 1 };
    const rainbow = rainbowStore.get();
    const names = filterBy(search, NAMED_COLOURS, ([n, x]) => `${n} ${x}`, () => panel.redraw());
    return html`<div class="colour-field" tabindex="0" role="slider" aria-label=${tp('Saturation and brightness. Use the arrow keys.', '飽和度同光暗，用方向鍵調。')} aria-valuetext=${`${Math.round(s * 100)}% ${Math.round(v * 100)}%`} aria-valuenow=${Math.round(s * 100)}
        style=${`--hue:${h}`} @keydown=${fieldKey} @pointerdown=${(e: PointerEvent) => { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); fieldAt(e); }} @pointermove=${(e: PointerEvent) => { if (e.buttons) fieldAt(e); }}>
        <span class="colour-dot" style=${`left:${s * 100}%;top:${(1 - v) * 100}%;background:${hex}`}></span></div>
      <label class="plain-field">${tp('Hue', '色相')}<input class="hue-line" type="range" min="0" max="359" .value=${String(Math.round(h))} @input=${(e: Event) => setHsv(+(e.target as HTMLInputElement).value, s, v)}></label>
      ${o.alpha ? html`<label class="plain-field">${tp('Opacity', '不透明度')} ${Math.round(color.a * 100)}%<input type="range" min="0" max="100" .value=${String(Math.round(color.a * 100))} @input=${(e: Event) => { color = { ...color, a: +(e.target as HTMLInputElement).value / 100 }; emit(); }}></label>` : nothing}
      <label class="plain-field">${tp('Type any notation', '任何寫法都打得')}<input .value=${typed || (o.alpha && color.a < 1 ? toHex8(color) : hex)} @change=${(e: Event) => take((e.target as HTMLInputElement).value)}></label>
      <p class="regex-error" role="status">${note}</p>
      <p><span class="colour-chip" style=${`background:${toHex8(color)}`}></span> ${tp('Contrast', '對比度')}: ${[[white, tp('on white', '對白色')], [black, tp('on black', '對黑色')]].map(([bg, label]) => { const r = contrast(color, bg as Rgb); return html`<span class="badge">${r.toFixed(2)}:1 ${label} ${r >= 4.5 ? tp('passes', '合格') : tp('too low for text', '做文字太淡')}</span> `; })}</p>
      <div class="row">${eyedropper ? html`<button class="plain-btn" @click=${() => new eyedropper().open().then((r) => take(r.sRGBHex), () => {})}>${tp('Pick from the screen', '喺熒幕吸色')}</button>` : html`<span class="why">${tp('This browser cannot pick a colour from the screen.', '呢個瀏覽器唔可以喺熒幕吸色。')}</span>`}
        ${o.onReset ? html`<button class="plain-btn" @click=${() => { o.onReset!(); panel.close(); }}>${tp('Reset this colour', '還原呢隻色')}</button>` : nothing}</div>
      ${o.rainbow ? html`<fieldset><legend>${tp('Rainbow', '彩虹')}</legend><label><input type="checkbox" .checked=${rainbow.on} @change=${(e: Event) => { rainbowStore.set({ ...rainbow, on: (e.target as HTMLInputElement).checked }); record('appearance', 'rainbow accent'); panel.redraw(); }}> ${tp('Move the accent around the colour wheel', '主色沿住色輪轉')}</label>
        <label class="plain-field">${tp('Speed for every rainbow', '所有彩虹嘅速度')} ${rainbow.level}<input type="range" min="1" max="4" .value=${String(rainbow.level)} @input=${(e: Event) => { rainbowStore.set({ ...rainbow, level: +(e.target as HTMLInputElement).value }); panel.redraw(); }}></label>
        <span class="help">${tp('With reduced motion it stays on one hue.', '減少動態嗰陣會停喺一隻色。')}</span></fieldset>` : nothing}
      <dl class="colour-formats">${formats(color).map(([name, value]) => html`<dt>${name}</dt><dd>${value ? html`<button class="id-chip" title=${tp('Copy', '複製')} @click=${() => copy(value, name)}><code>${value}</code></button>` : html`<span class="muted">${tp('no name for this colour', '呢隻色冇名')}</span>`}</dd>`)}</dl>
      <span class="help">${tp('CMYK is a plain conversion, not a print profile.', 'CMYK 只係簡單換算，唔係印刷色彩檔。')}</span>
      <details><summary>${tp('Named colours', '有名嘅顏色')}</summary>${searchBox({ label: tp('Search colour names', '搜尋顏色名'), state: search, onChange: () => panel.redraw() })}
        <div class="swatches">${names.items.map(([n, x]) => html`<button class="swatch" style=${`background:${x}`} title=${n} aria-label=${n} @click=${() => take(n)}></button>`)}</div></details>`;
  }
  // Opened last: the first draw uses every handler declared above.
  const panel: ReturnType<typeof openPanel> = openPanel('colour', () => o.title, () => body(), { anchor: o.anchor, width: 360, height: 560 });
}
