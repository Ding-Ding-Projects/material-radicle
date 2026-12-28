// Material Design 3 for the boards. The tokens are the app's own file, so a board and the page built
// from it cannot drift apart. Component sizes, shapes and states follow Google's published component
// tokens (the Apache 2.0 @material/web package) and m3.material.io.
import { readFileSync } from 'node:fs';

/** The default accent is Google's own blue, which has a hand-tuned scheme. Any other accent gets one worked out from its hue. */
export const ACCENT = '#0b57d0';
export const v = (n) => `var(--md-sys-color-${n})`;
export const MONO = `font-family:'Google Sans Code',ui-monospace,monospace`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const FONTS = 'https://fonts.googleapis.com/css2?family=Google+Sans+Flex:opsz,wght,ROND@6..144,1..1000,0..100&amp;family=Google+Sans+Code:wght@300..800&amp;family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,300..600,0..1,0&amp;display=block';

const tokens = readFileSync(new URL('../../ui/src/styles/material-tokens.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '').replaceAll(':root[data-dark="true"]', '.mr[data-dark="on"]').replaceAll(':root', '.mr').replace(/\s*\n\s*/g, '').replace(/;\s+/g, ';');
const role = (o) => Object.entries(o).map(([k, [l, c, h]]) => `--md-sys-color-${k}:oklch(from var(--accent) ${l} ${c} calc(h + ${h ?? 0}))`).join(';');
const OWN = `.mr[data-own="on"]{--md-sys-color-primary:var(--accent);${role({ 'primary-container': [.91, .045], 'on-primary-container': [.38, .12], secondary: [.47, .06], 'secondary-container': [.92, .05, -20], 'on-secondary-container': [.38, .07, -20], tertiary: [.47, .1, 90], 'tertiary-container': [.91, .06, 90], 'on-tertiary-container': [.38, .08, 90], 'surface-container-low': [.985, .004], 'surface-container': [.965, .008], 'surface-container-high': [.945, .011], 'surface-container-highest': [.91, .012] })}}
.mr[data-own="on"][data-dark="on"]{${role({ primary: [.83, .085], 'on-primary': [.3, .1], 'primary-container': [.4, .12], 'on-primary-container': [.91, .045], secondary: [.82, .05, -20], 'secondary-container': [.38, .07, -20], 'on-secondary-container': [.92, .05, -20], tertiary: [.8, .1, 90], 'tertiary-container': [.38, .08, 90], 'on-tertiary-container': [.91, .06, 90], surface: [.18, .004], 'surface-container-low': [.22, .005], 'surface-container': [.24, .006], 'surface-container-high': [.28, .008], 'surface-container-highest': [.33, .009] })}}`;

const wave = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='10'%3E%3Cpath d='M-8 5q8-6 16 0t16 0 16 0' fill='none' stroke='%23000' stroke-width='4'/%3E%3C/svg%3E\")";
const tick = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 18'%3E%3Cpath d='m4 9.2 3.3 3.3L14 5.8' fill='none' stroke='%23000' stroke-width='2'/%3E%3C/svg%3E\")";

/** Everything the boards share. Goes into every board's style element. */
export const MATERIAL_CSS = `.mr{--accent:${ACCENT};--ok:var(--add);--ok-bg:var(--add-bg);--bad:var(--del);--bad-bg:var(--del-bg)}
${tokens}
.mr[data-dark="on"]{color-scheme:dark}
${OWN}
.mr{position:relative;isolation:isolate;background:var(--window);font-optical-sizing:auto;line-height:20px}
.mr h1,.mr h2,.mr h3{font-variation-settings:var(--type-emphasis);text-wrap:pretty}
.ms{font-family:'Material Symbols Rounded';font-weight:400;line-height:1;font-feature-settings:'liga';display:inline-block;width:1em;height:1em;overflow:hidden;flex:none;white-space:nowrap}
.mr .pane{background:var(--card)}
.mr .sheetp{background:${v('surface')}}
.mr .mr-over{--float:color-mix(in srgb,${v('surface-container-high')} 95%,transparent)}
.mr .float,.mr [style*="box-shadow:0 "]:not([style*="inverse-surface"]){background:var(--float)!important;-webkit-backdrop-filter:var(--frost);backdrop-filter:var(--frost);box-shadow:var(--lift-2)!important;border-color:transparent!important}
.mr button:not(:disabled):not([role=switch],[role=radio]):hover,.mr a.b:hover,.mr .row:not([data-still]):hover,.mr .opt:hover{background-image:linear-gradient(var(--hover) 0 0)!important}
.mr button:not(:disabled):not([role=switch],[role=radio]):active{background-image:linear-gradient(var(--press) 0 0)!important}
.mr button.b,.mr a.b{transition:border-radius .35s var(--spring-fast),background-color .2s var(--fade),color .2s var(--fade)}
.mr button.b:not(:disabled):active,.mr a.b:active{border-radius:8px!important}
.mr button:disabled{background:color-mix(in srgb,${v('on-surface')} 10%,transparent)!important;color:color-mix(in srgb,${v('on-surface')} 38%,transparent)!important;border-color:transparent!important;cursor:not-allowed}
.mr :focus-visible{outline:3px solid ${v('secondary')};outline-offset:2px}
.mr [aria-pressed="true"],.mr [aria-selected="true"],.mr .row[data-on="true"]{background-color:var(--chosen)!important;color:var(--on-chosen)!important;border-color:transparent!important}
.mr .row[data-on="true"]{border-radius:16px!important}
.mr button.chip[aria-pressed="true"]::before{content:'check';font:400 18px/1 'Material Symbols Rounded';font-feature-settings:'liga'}.mr button.chip[aria-pressed="true"]{padding-left:8px!important}.mr button.chip[aria-pressed="true"]>.ms{display:none}
.mr .seg-list{display:grid;gap:2px;list-style:none;margin:0;padding:0}.mr .seg-list>*{border-radius:4px;transition:border-radius .35s var(--spring-fast)}.mr .seg-list>:first-child{border-top-left-radius:20px!important;border-top-right-radius:20px!important}.mr .seg-list>:last-child{border-bottom-left-radius:20px!important;border-bottom-right-radius:20px!important}.mr .seg-list>.row:has(a,button,input):hover{border-radius:12px}
.mr .tf{position:relative;display:flex;align-items:center}
.mr .tf>label{position:absolute;left:16px;top:-8px;max-width:calc(100% - 32px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;line-height:16px;color:${v('on-surface-variant')};pointer-events:none;z-index:1}
.mr .tf>fieldset{position:absolute;inset:-5px 0 0;margin:0;padding:0 12px;min-width:0;border:1px solid ${v('outline')};border-radius:4px;pointer-events:none}.mr .tf>fieldset>legend{padding:0;height:11px;font-size:12px;max-width:100%}.mr .tf>fieldset>legend>span{padding:0 4px;visibility:hidden;white-space:nowrap}
.mr .tf:focus-within>fieldset{border:2px solid ${v('primary')};padding:0 11px}.mr .tf:focus-within>label{color:${v('primary')}}.mr .tf.bad>fieldset{border-color:${v('error')}}.mr .tf.bad>label{color:${v('error')}}
.mr .tf>input,.mr .tf>textarea,.mr .tf>.lb>.lbb,.mr .tf>select{width:100%;min-height:56px;padding:8px 16px;border:0!important;outline:0;background:transparent!important;color:inherit;font:inherit;font-size:16px;line-height:24px;border-radius:4px}.mr .tf>textarea{padding-block:16px;resize:vertical;display:block}.mr .tf>.lb{flex:1}
.mr input[type=checkbox]{appearance:none;width:18px;height:18px;margin:0;flex:none;border:2px solid ${v('on-surface-variant')};border-radius:2px;display:inline-grid;place-items:center}.mr input[type=checkbox]:checked{background:${v('primary')};border-color:${v('primary')}}.mr input[type=checkbox]:checked::after{content:'';width:18px;height:18px;background:${v('on-primary')};-webkit-mask:${tick};mask:${tick}}
.mr input[type=radio]{appearance:none;width:20px;height:20px;margin:0;flex:none;border-radius:99px;border:2px solid ${v('on-surface-variant')}}.mr input[type=radio]:checked{border-color:${v('primary')};background:radial-gradient(circle,${v('primary')} 5px,transparent 5.6px)}
.mr input[type=range]{appearance:none;height:44px;background:transparent;overflow:hidden;--c:${v('primary')};--r:${v('secondary-container')}}.mr input[type=range]::-webkit-slider-thumb{appearance:none;width:4px;height:44px;border-radius:2px;background:var(--c);border-image:linear-gradient(90deg,var(--c) 50%,var(--r) 0) 0 1/calc(50% - 8px) 100vw/0 calc(100vw + 6px);clip-path:polygon(0 0,100% 0,100% calc(50% - 8px),calc(100% + 6px) calc(50% - 8px),100vw calc(50% - 8px),100vw calc(50% + 8px),calc(100% + 6px) calc(50% + 8px),calc(100% + 6px) calc(50% - 8px),100% calc(50% - 8px),100% 100%,0 100%,0 calc(50% - 8px),-6px calc(50% - 8px),-6px calc(50% + 8px),-100vw calc(50% + 8px),-100vw calc(50% - 8px),-6px calc(50% - 8px),0 calc(50% - 8px))}
.sw{width:52px;height:32px;border-radius:999px;flex:none;position:relative;background:${v('surface-container-highest')};border:2px solid ${v('outline')};transition:background .2s}.sw::after{content:'';position:absolute;left:6px;top:6px;width:16px;height:16px;border-radius:999px;background:${v('outline')};transition:translate .35s var(--spring-fast),scale .35s var(--spring-fast)}[aria-checked="true"]>.sw{background:${v('primary')};border-color:${v('primary')}}[aria-checked="true"]>.sw::after{translate:20px;scale:1.5;background:${v('on-primary')}}[aria-checked="true"]>.sw::before{content:'';position:absolute;right:6px;top:6px;width:16px;height:16px;z-index:1;background:${v('primary')};-webkit-mask:${tick};mask:${tick}}
.rd{width:20px;height:20px;flex:none;border-radius:999px;border:2px solid ${v('on-surface-variant')}}.opt[aria-checked="true"],.opt:has(>input:checked){background-color:var(--chosen)!important;color:var(--on-chosen)!important;border-color:transparent!important;border-radius:16px!important}.opt[aria-checked="true"]>.rd{border-color:${v('primary')};background:radial-gradient(circle,${v('primary')} 5px,transparent 5.6px)}
.shine{position:relative;animation:glow 2.6s ease-in-out infinite}.shine::before,.shine::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;animation:sheen 3.6s cubic-bezier(.4,0,.2,1) infinite}.shine::after{background:linear-gradient(110deg,transparent 34%,var(--sheen) 50%,transparent 66%) no-repeat 160% 0/260% 100%}.shine::before{padding:2px;background:linear-gradient(110deg,transparent 34%,var(--sheen-rim) 50%,transparent 66%) no-repeat 160% 0/260% 100%;-webkit-mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}.shine:disabled,.shine:disabled::before,.shine:disabled::after{animation:none;background-image:none}
@keyframes sheen{0%{background-position:160% 0}55%,100%{background-position:-60% 0}}@keyframes glow{0%,100%{box-shadow:0 1px 4px 0 var(--glow)}50%{box-shadow:0 2px 20px 3px var(--glow)}}
.wavy{-webkit-mask:${wave} 0 50%/32px 10px repeat-x;mask:${wave} 0 50%/32px 10px repeat-x;background:${v('primary')};height:10px;animation:drift 1.4s linear infinite}@keyframes drift{to{-webkit-mask-position:32px 50%;mask-position:32px 50%}}
.busy{display:inline-block;width:1em;height:1em;background:${v('primary')};clip-path:var(--shape-sunny);animation:morph 4.5s var(--spring) infinite;flex:none}@keyframes morph{0%{clip-path:var(--shape-sunny)}33%{clip-path:var(--shape-cookie);transform:rotate(140deg)}66%{clip-path:var(--shape-soft);transform:rotate(280deg)}100%{clip-path:var(--shape-sunny);transform:rotate(450deg)}}
@media (prefers-reduced-transparency:reduce){.mr{--float:${v('surface-container')}}.mr .float{-webkit-backdrop-filter:none;backdrop-filter:none}}`;

/** Button colours, as Google's button tokens have them. */
export const KIND = {
  filled: `background:${v('primary')};color:${v('on-primary')};border:0`,
  tonal: `background:${v('secondary-container')};color:${v('on-secondary-container')};border:0`,
  outlined: `background:transparent;color:${v('on-surface-variant')};border:1px solid ${v('outline-variant')}`,
  text: `background:transparent;color:${v('primary')};border:0`,
  danger: `background:${v('error')};color:${v('on-error')};border:0`,
};
export const buttonStyle = (kind, o = {}) => { const h = o.big ? 56 : 40; return `min-height:${h}px;padding:0 ${kind === 'text' ? 12 : o.big ? 24 : 16}px;border-radius:${h / 2}px;${KIND[kind]};font:inherit;font-size:${o.big ? 16 : 14}px;font-weight:500;display:inline-flex;align-items:center;justify-content:center;gap:8px;white-space:nowrap;text-decoration:none;${o.full ? 'width:100%;' : ''}`; };
/** The outlined text field: the label sits in a gap in the outline. */
export const notch = (id, l, control, bad) => `<div class="tf${bad ? ' bad' : ''}">${control}<label for="${id}">${l}</label><fieldset aria-hidden="true"><legend><span>${l}</span></legend></fieldset></div>`;

/** A row of joined buttons, one or more of them chosen. */
export const GROUP_CSS = `.seg{display:flex;gap:2px}.seg button{min-height:40px;padding:0 16px;border:0;border-radius:8px;background:${v('surface-container-highest')};color:${v('on-surface-variant')};font:inherit;font-size:14px;font-weight:500;transition:border-radius .35s var(--spring-fast),background-color .2s var(--fade)}.seg button:first-child{border-radius:20px 8px 8px 20px}.seg button:last-child{border-radius:8px 20px 20px 8px}.mr .seg button[aria-pressed="true"]{border-radius:20px;background-color:${v('primary')}!important;color:${v('on-primary')}!important}`;

const SIZE = { 12.5: 12, 13: 14, 13.5: 14, 14.5: 14, 15: 16, 17: 16, 18: 16, 19: 22, 20: 22, 21: 22, 26: 24, 27: 28, 30: 28, 34: 32, 44: 45, 46: 45, 64: 57 };
const CORNER = { 5: 4, 6: 4, 9: 8, 10: 12, 14: 16, 15: 16, 18: 16, 22: 20, 24: 28, 26: 28, 30: 28, 32: 28 };
/** Puts type sizes, weights and corners written in a board onto Material's scales. Icons and code keep their sizes. */
export const onScale = (html) => html.replace(/style="([^"]*)"/g, (m, s, at) => {
  const icon = /class="ms"[^>]*$/.test(html.slice(Math.max(0, at - 60), at)), mono = s.includes('Google Sans Code');
  let t = s.replace(/font-weight:(5[1-9]\d|6\d\d)/g, 'font-weight:500').replace(/border-radius:(\d+)px(?![ \d])/g, (x, n) => (CORNER[n] ? `border-radius:${CORNER[n]}px` : x));
  // An outlined box on the old soft grey is a filled card here.
  if (/border:1px solid var\(--md-sys-color-outline-variant\)/.test(t) && /background:var\(--md-sys-color-surface-container-low\)/.test(t) && !/border-radius:(4|8|999)px/.test(t)) t = t.replace(/border:1px solid var\(--md-sys-color-outline-variant\)/, 'border:0').replace(/background:var\(--md-sys-color-surface-container-low\)/, 'background:var(--card)').replace(/border-radius:\d+px/, 'border-radius:28px');
  if (/border:1px solid var\(--md-sys-color-outline\)/.test(t) && /border-radius:999px/.test(t) && /background:var\(--md-sys-color-surface\)/.test(t)) t = t.replace(/border:1px solid var\(--md-sys-color-outline\)/, 'border:0').replace(/background:var\(--md-sys-color-surface\)/, 'background:var(--field)');
  if (!icon) t = t.replace(/font-size:([\d.]+)px/g, (x, n) => (mono && n < 15 ? `font-size:13px` : SIZE[n] ? `font-size:${SIZE[n]}px` : x));
  return `style="${t}"`;
});
