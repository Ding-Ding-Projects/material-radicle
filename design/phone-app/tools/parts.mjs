// Parts shared by the boards of the phone apps. The look comes from ../../tools/lib.mjs, the same
// parts as every other board; this file adds only the frame of a phone.
import { btn, esc, ic, iconBtn, iff, v } from '../../tools/lib.mjs';

export const W = 390;
export const H = 844;
const PLACES = [['Home', 'home', 'Home'], ['Repositories', 'folder_open', 'Repositories'], ['Storage', 'lock', 'Storage-Files'], ['Notifications', 'notifications', 'Home']];

/** The bar at the top. back: the board the arrow opens. */
export const topBar = (title, o = {}) => `<header style="flex:none;min-height:64px;margin-top:44px;padding:0 4px 0 ${o.back ? 4 : 16}px;display:flex;align-items:center;gap:4px">${o.back ? `<a href="${o.back}.dc.html" aria-label="Back" style="width:48px;height:48px;display:grid;place-items:center;color:${v('on-surface')}!important">${ic('arrow_back', 24)}</a>` : ''}<h1 style="margin:0;flex:1;min-width:0;font-size:22px;line-height:28px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${title}</h1>${o.acts ?? ''}</header>`;

/** Four places and More. The bar is a little see-through, since the page moves under it. */
export const bottomBar = (on) => `<nav aria-label="Main" style="position:absolute;left:0;right:0;bottom:0;z-index:5;height:98px;padding:12px 8px 34px;display:flex;background:color-mix(in srgb,${v('surface-container')} 86%,transparent);backdrop-filter:blur(18px)">${PLACES.map(([n, i, to]) => `<a href="${to}.dc.html"${n === on ? ' aria-current="page"' : ''} style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;text-decoration:none;font-size:12px;line-height:16px;font-weight:500;color:${n === on ? v('secondary') : v('on-surface-variant')}!important"><span style="width:56px;height:32px;border-radius:16px;display:grid;place-items:center;${n === on ? `background:var(--chosen);color:var(--on-chosen)` : ''}">${ic(i, 24, n === on ? 1 : 0)}</span>${n}</a>`).join('')}<a href="More.dc.html"${on === 'More' ? ' aria-current="page"' : ''} style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;text-decoration:none;font-size:12px;line-height:16px;font-weight:500;color:${v('on-surface-variant')}!important"><span style="width:56px;height:32px;border-radius:16px;display:grid;place-items:center;${on === 'More' ? 'background:var(--chosen);color:var(--on-chosen)' : ''}">${ic('more_horiz', 24)}</span>More</a></nav>`;

export const page = (inner, o = {}) => `<main style="flex:1;min-height:0;overflow-y:auto;padding:${o.top ?? 4}px 16px ${o.bar === false ? 40 : 120}px;display:grid;grid-template-columns:minmax(0,1fr);gap:${o.gap ?? 16}px;align-content:start;grid-auto-rows:max-content">${inner}</main>`;
export const foot = (inner) => `<div style="flex:none;padding:12px 16px 40px;display:grid;gap:8px">${inner}</div>`;
export const lede = (t) => `<p style="margin:0;font-size:16px;line-height:24px;color:${v('on-surface-variant')}">${t}</p>`;
export const group = (t, end = '') => `<div style="display:flex;align-items:center;min-height:32px;padding:0 4px"><h2 style="margin:0;flex:1;font-size:14px;line-height:20px;font-weight:600;color:${v('primary')}">${t}</h2>${end}</div>`;

/** A row of a list: something in front, two lines, something behind. */
export const item = (front, title, sub, end = '', o = {}) => {
  const inner = `${front}<span style="flex:1;min-width:0"><span style="display:block;font-size:16px;line-height:24px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${title}</span>${sub ? `<span style="display:block;font-size:14px;line-height:20px;color:${v('on-surface-variant')}">${sub}</span>` : ''}</span>${end}`;
  const st = `min-height:${o.h ?? 72}px;padding:8px ${end ? 8 : 16}px 8px 16px;display:flex;align-items:center;gap:16px;background:var(--row);border-radius:4px;color:${v('on-surface')}!important;text-decoration:none`;
  return o.href ? `<li><a href="${o.href}.dc.html" style="${st}">${inner}</a></li>` : `<li style="${st}">${inner}</li>`;
};
export const lines = (items) => `<ul class="seg-list" style="border-radius:24px;overflow:hidden">${items.join('')}</ul>`;

const KIND = { photo: ['image', 'tertiary'], pdf: ['picture_as_pdf', 'error'], text: ['description', 'primary'], video: ['movie', 'secondary'], folder: ['folder', 'primary'], sound: ['music_note', 'tertiary'], zip: ['folder_zip', 'secondary'] };
export const fileMark = (k, s = 48) => `<span aria-hidden="true" style="width:${s}px;height:${s}px;border-radius:14px;flex:none;display:grid;place-items:center;background:${v(`${KIND[k][1]}-container`)};color:${v(`on-${KIND[k][1]}-container`)}">${ic(KIND[k][0], Math.round(s / 2), 1)}</span>`;

/** The one main thing on a page, floating above the bar. */
export const fab = (label, icon, on) => `<button type="button" class="b shine"${on ? ` onClick="{{ ${on} }}"` : ''} style="position:absolute;right:16px;bottom:114px;z-index:6;height:56px;padding:0 20px 0 16px;border:0;border-radius:16px;background:${v('primary')};color:${v('on-primary')};font:inherit;font-size:16px;font-weight:500;display:flex;align-items:center;gap:12px;box-shadow:var(--lift-3)">${ic(icon, 24)}${label}</button>`;

/** A sheet from the bottom of the screen. */
export const sheet = (name, title, body, close = 'closeSheet', show = true) => {
  const s = `<div style="position:absolute;inset:0;z-index:20;background:rgb(0 0 0 / .32);display:flex;align-items:flex-end"><section role="dialog" aria-modal="true" aria-label="${esc(title)}" style="width:100%;max-height:92%;overflow-y:auto;border-radius:28px 28px 0 0;background:var(--float);backdrop-filter:var(--frost);box-shadow:var(--lift-3);padding:12px 16px 40px;display:grid;grid-template-columns:minmax(0,1fr);gap:16px;animation:sheet .3s var(--fade) both"><span aria-hidden="true" style="justify-self:center;width:32px;height:4px;border-radius:2px;background:${v('outline')}"></span><div style="display:flex;align-items:center;gap:8px;padding-left:8px"><h2 style="margin:0;flex:1;min-width:0;font-size:22px;line-height:28px;font-weight:500">${title}</h2>${iconBtn('close', 'Close', { size: 48, is: 24, on: close })}</div>${body}</section></div>`;
  return name ? iff(name, s, show) : s;
};
export const big = (label, o = {}) => btn(label, { kind: 'filled', big: true, full: true, ...o, style: `width:100%;justify-content:center;min-height:56px;font-size:16px;${o.style ?? ''}` });
export const act = (icon, label, o = {}) => `<li><button type="button" class="row"${o.on ? ` onClick="{{ ${o.on} }}"` : ''} style="width:100%;min-height:56px;padding:0 16px;border:0;border-radius:4px;background:var(--row);color:${o.bad ? v('error') : 'inherit'};font:inherit;font-size:16px;text-align:left;display:flex;align-items:center;gap:16px">${ic(icon, 24)}<span style="flex:1">${label}</span></button></li>`;
export const phone = (name, title, group_, note, body, o = {}) => ({ name, title, page: group_, w: W, h: H, phone: true, note, body, ...o });
