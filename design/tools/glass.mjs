// The glass look for the boards. The tokens are the app's own file, so a board and the page built
// from it cannot drift apart. The rest finds the parts of a board by the inline styles they carry.
import { readFileSync } from 'node:fs';

/** The scheme the app makes from the shipped accent, #0b6e63. The accent Tweak still drives it. */
export const ACCENT = '#0b6e63';
const LIGHT = `--md-sys-color-primary:var(--accent);--md-sys-color-on-primary:#fff;--md-sys-color-primary-container:color-mix(in oklab,var(--accent) 20%,#f2fbf8);--md-sys-color-on-primary-container:color-mix(in oklab,var(--accent) 55%,#000);--md-sys-color-secondary-container:color-mix(in oklab,var(--accent) 17%,#f0f7f5);--md-sys-color-on-secondary-container:color-mix(in oklab,var(--accent) 34%,#0b1513);--md-sys-color-tertiary-container:#cce5ff;--md-sys-color-on-tertiary-container:#0d2c44;--md-sys-color-surface:var(--well);--md-sys-color-surface-container-lowest:#fff;--md-sys-color-surface-container-low:var(--pane);--md-sys-color-surface-container:var(--tint-1);--md-sys-color-surface-container-high:var(--tint-2);--md-sys-color-surface-container-highest:var(--tint-3);--md-sys-color-on-surface:#14201d;--md-sys-color-on-surface-variant:#3c4a46;--md-sys-color-outline:#6a7874;--md-sys-color-outline-variant:color-mix(in srgb,var(--accent) 20%,transparent);--md-sys-color-error:#ba1a1a;--md-sys-color-on-error:#fff;--md-sys-color-error-container:#ffdad6;--md-sys-color-on-error-container:#690005;--md-sys-color-inverse-surface:#22302c;--md-sys-color-inverse-on-surface:#eef5f2;--add:#14592a;--add-bg:rgb(46 160 90 / .2);--del:#9c1410;--del-bg:rgb(214 60 50 / .16);--warn:#6b4100;--warn-bg:rgb(255 176 60 / .34);--ok:var(--add);--ok-bg:var(--add-bg);--bad:var(--del);--bad-bg:var(--del-bg)`;
const DARK = `color-scheme:dark;--md-sys-color-primary:color-mix(in oklab,var(--accent) 38%,#c9fff5);--md-sys-color-on-primary:color-mix(in oklab,var(--accent) 45%,#000);--md-sys-color-primary-container:color-mix(in oklab,var(--accent) 66%,#02100d);--md-sys-color-on-primary-container:#d3fbf3;--md-sys-color-secondary-container:color-mix(in srgb,var(--md-sys-color-primary) 26%,#10211d);--md-sys-color-on-secondary-container:#dff5ef;--md-sys-color-tertiary-container:#2d4960;--md-sys-color-on-tertiary-container:#cce5ff;--md-sys-color-surface-container-lowest:#0b1110;--md-sys-color-on-surface:#e3ebe8;--md-sys-color-on-surface-variant:#bccac5;--md-sys-color-outline:#8a9793;--md-sys-color-outline-variant:rgb(255 255 255 / .13);--md-sys-color-error:#ffb4ab;--md-sys-color-on-error:#690005;--md-sys-color-error-container:#7d1510;--md-sys-color-on-error-container:#ffdad6;--md-sys-color-inverse-surface:#e3ebe8;--md-sys-color-inverse-on-surface:#22302c;--add:#9fe0b0;--add-bg:rgb(60 190 110 / .2);--del:#ffb4ab;--del-bg:rgb(255 90 78 / .2);--warn:#ffcf87;--warn-bg:rgb(255 170 50 / .22)`;

const tokens = readFileSync(new URL('../../ui/src/styles/glass-tokens.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '').replaceAll(':root[data-dark="true"]', '.mr[data-dark="on"]').replaceAll(':root', '.mr')
  .replace(/\s*\n\s*/g, '').replace(/;\s+/g, ';');

export const GLASS_CSS = `.mr{--accent:${ACCENT};${LIGHT}}
.mr[data-dark="on"]{${DARK}}
${tokens}
.mr{position:relative;isolation:isolate;background-color:var(--ground-3)}
.mr::before{content:'';position:absolute;inset:0;z-index:-1;background:var(--lights) no-repeat}
.mr h1{font-stretch:122%;font-weight:640!important;letter-spacing:-.028em!important}.mr h2{font-stretch:112%}
.mr .sheetp{box-shadow:inset 0 1px 0 rgb(255 255 255 / .5),inset 0 0 0 1px var(--hair)}
.mr .pane{background:var(--pane);-webkit-backdrop-filter:var(--frost);backdrop-filter:var(--frost);box-shadow:var(--edge),var(--cast);border-color:transparent!important}
.mr [style*="background:var(--md-sys-color-surface-container-low)"]{-webkit-backdrop-filter:var(--frost);backdrop-filter:var(--frost);box-shadow:var(--edge);border-color:transparent!important}
.mr [style*="box-shadow:0 "]{background:var(--pane-float)!important;-webkit-backdrop-filter:var(--frost-high);backdrop-filter:var(--frost-high);box-shadow:var(--edge),var(--cast-high)!important;border-color:transparent!important}
.mr .pane [style*="background:var(--md-sys-color-surface-container-low)"]{-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:none;background:transparent!important}
.mr .pane .pane{-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:var(--edge)}
.mr .float{background:var(--pane-float)!important;-webkit-backdrop-filter:var(--frost-high);backdrop-filter:var(--frost-high);box-shadow:var(--edge),var(--cast-high)!important}
.mr .marked{background:var(--mark)!important;box-shadow:inset 0 1px 0 rgb(255 255 255 / .6),0 0 0 1px var(--hair)}.mr[data-dark="on"] .marked{box-shadow:inset 0 1px 0 rgb(255 255 255 / .22),0 0 0 1px var(--hair)}
.mr .shine,.mr .solid{background-image:var(--sheen)!important;box-shadow:inset 0 1px 0 rgb(255 255 255 / .5),0 8px 18px -10px var(--glass-shade)}
.mr select,.mr textarea,.mr input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]){box-shadow:inset 0 1px 3px color-mix(in srgb,var(--lit-ink) 14%,transparent)}
@media (prefers-reduced-transparency:reduce){.mr{--pane:var(--pane-solid);--pane-float:var(--pane-solid)}.mr .pane,.mr .float{-webkit-backdrop-filter:none;backdrop-filter:none}}
`;
