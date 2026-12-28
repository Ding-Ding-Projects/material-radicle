// Parts shared by the Minecraft server boards.
import { app, badge, boardOnly, chip, dot, head, iconBtn, ic, mut, PAGES, row, subTabs, v } from '../../lib.mjs';

const TOOLS = ['Tools', 'construction', 'Server-List'];
/** The app frame with Tools in the main navigation. The other boards gain it when lib.mjs does. */
export function tools(o, body) {
  const add = !PAGES.some((x) => x[0] === 'Tools');
  if (add) PAGES.splice(5, 0, TOOLS);
  try { return app({ nav: 'Tools', tab: 'Minecraft servers', ...o }, body); } finally { if (add) PAGES.splice(5, 1); }
}
export const crumb = (...parts) => `<nav aria-label="Where you are" style="display:flex;flex-wrap:wrap;align-items:center;gap:2px 4px;font-size:13px;margin-bottom:-12px">${parts.map(([t, f], i) => `${i ? ic('chevron_right', 16, 0, `color:${v('on-surface-variant')}`) : ''}${f ? `<a class="hit" href="${f}.dc.html" style="display:inline-flex;align-items:center;min-width:32px">${t}</a>` : `<span style="color:${v('on-surface-variant')}">${t}</span>`}`).join('')}</nav>`;
/** The runtime scrolls whatever carries this mark into view, so the open section shows on a phone too. */
const shown = (tabs) => tabs.replace(' aria-current="page"', ' aria-current="page" data-tab-on');
const FLEET = [['Servers', 'dns', 6, 'Server-List'], ['Where they run', 'lan', 4, 'Server-Targets'], ['Find existing', 'travel_explore', 0, 'Server-Adopt']];
export const fleetHead = (active, sub, actions) => `${crumb(['Tools'])}${head('Minecraft servers', sub, actions)}${shown(subTabs('Minecraft sections', FLEET, active))}`;
const TABS = [['Overview', 'monitoring', 0, 'Server-Overview'], ['Console', 'terminal', 0, 'Server-Console'], ['Settings', 'tune', 0, 'Server-Settings'], ['Players', 'group', 0, 'Server-Players'], ['Whitelist', 'how_to_reg', 0, 'Approval-Settings'], ['Worlds', 'public', 0, 'Server-Worlds'], ['Generator', 'landscape', 0, 'Generator-Area'], ['Add-ons', 'extension', 0, 'Server-Addons'], ['Backups', 'backup', 0, 'Server-Backups'], ['Schedule', 'event_repeat', 0, 'Server-Schedule'], ['Version', 'deployed_code_history', 0, 'Server-Version']];
/** o: name, sub, state (badge markup) */
export const srvHead = (active, actions = '', o = {}) => `${crumb(['Tools'], ['Minecraft servers', 'Server-List'], [o.name ?? 'demo-survival'])}
${head(`${o.name ?? 'demo-survival'} <span style="display:inline-block;vertical-align:4px;margin-left:6px;letter-spacing:0">${o.state ?? running}</span>`, o.sub ?? 'Paper 1.21.11 on this PC, port 25565, 7 of 20 players', actions)}
${shown(subTabs('Server sections', TABS, active))}`;
export const running = `<span style="display:inline-flex;align-items:center;gap:6px;padding:2px 8px;border-radius:6px;font-size:12px;font-weight:600;line-height:18px;background:var(--add-bg);color:var(--add)">${dot('ok', true)}Running</span>`;
export const stopped = badge('Stopped', 'plain', 'stop_circle');
export const spin = (s = 18) => ic('progress_activity', s, 0, `color:${v('primary')};animation:spin 1.2s linear infinite`);

/** Several faces of one board. Returns the chips for a person at the canvas and the values behind them. */
export function views(items, key = 'view') {
  return {
    chips: boardOnly(items.map(([k, t]) => chip(t, `is_${k}`, `to_${k}`)).join('')),
    vals: items.map(([k]) => `is_${k}: s.${key} === '${k}', to_${k}: set({ ${key}: '${k}' }),`).join(' '),
  };
}
/** One number with minus, a field and plus. Needs num(key) in vals. */
export const stepper = (aria, key, unit = '', w = 74) => `<span style="display:inline-flex;align-items:center;gap:8px;white-space:nowrap"><span style="display:inline-flex;align-items:center;border:1px solid ${v('outline')};border-radius:12px;background:${v('surface')};overflow:hidden">${iconBtn('remove', `Less: ${aria}`, { on: `${key}Dn`, size: 40, is: 18 })}<input aria-label="${aria}" inputmode="numeric" value="{{ ${key} }}" onInput="{{ ${key}Set }}" onChange="{{ ${key}Set }}" style="width:${w}px;height:40px;border:0;border-left:1px solid ${v('outline-variant')};border-right:1px solid ${v('outline-variant')};background:transparent;color:inherit;font:inherit;font-size:14px;text-align:center;padding:0">${iconBtn('add', `More: ${aria}`, { on: `${key}Up`, size: 40, is: 18 })}</span>${unit ? mut(unit) : ''}</span>`;
export const num = (key, min, max, step = 1) => `${key}: s.${key}, ${key}Up: () => this.setState({ ${key}: Math.min(${max}, (+s.${key} || 0) + ${step}) }), ${key}Dn: () => this.setState({ ${key}: Math.max(${min}, (+s.${key} || 0) - ${step}) }), ${key}Set: (e) => this.setState({ ${key}: Math.max(${min}, Math.min(${max}, parseInt(e.target.value, 10) || ${min})) }),`;
/** On a phone, the last small button of a row moves to its top corner, so it never takes a line of its own. */
export const PHONE_ROWS = '.mr[data-dark="on"]{color-scheme:dark}@media (max-width:700px){.mr li.row{position:relative}.mr li.row>button[aria-label^="More for"]:last-child,.mr li.row>button[aria-label^="Change"]:last-child{position:absolute!important;right:4px;top:4px}.mr li.row:has(>button[aria-label^="More for"]:last-child),.mr li.row:has(>button[aria-label^="Change"]:last-child){padding-right:52px!important}.mr .mc-set:has(.sw){display:grid!important;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px!important}.mr .mc-set:has(.sw)>:nth-child(3){grid-column:1}.mr li.row>span{text-align:left!important;padding-right:0!important}.mr .mc-here::after{content:" here"}.mr ul:not(.mc-list):not(.mc-who)>li.row:has(>.ms:first-child,>[aria-hidden="true"]:first-child:not(.rd),>.sw-only:first-child,>[role="switch"]:first-child){padding-left:60px!important}.mr ul:not(.mc-list):not(.mc-who)>li.row>.ms:first-child,.mr ul:not(.mc-list):not(.mc-who)>li.row>[aria-hidden="true"]:first-child:not(.rd){position:absolute;left:14px;top:10px}.mr ul:not(.mc-list):not(.mc-who)>li.row>[role="switch"]:first-child{position:absolute;left:8px;top:6px}}';
let n = 0;
/** A select with only an accessible name, for use inside a row. */
export const pick = (aria, options, w = 170) => `<select id="mc${++n}" aria-label="${aria}" style="width:${w}px;max-width:100%;min-height:38px;padding:0 8px;border:1px solid ${v('outline')};border-radius:12px;background:${v('surface')};color:${v('on-surface')};font:inherit;font-size:14px">${options.map((x) => `<option>${x}</option>`).join('')}</select>`;
export const input = (aria, value, w = 260, mono) => `<input id="mc${++n}" aria-label="${aria}" value="${value}" style="width:${w}px;max-width:100%;min-height:38px;padding:0 10px;border:1px solid ${v('outline')};border-radius:12px;background:${v('surface')};color:${v('on-surface')};font:inherit;font-size:14px;${mono ? "font-family:'Google Sans Code',monospace;" : ''}">`;
/** A switch with only an accessible name, for use inside a row. on: value name, act: handler name. */
export const sw = (aria, on, act) => `<button type="button" role="switch" aria-label="${aria}" aria-checked="${typeof on === 'string' ? `{{ ${on} }}` : on}"${act ? ` onClick="{{ ${act} }}"` : ''} style="min-height:38px;padding:0;border:0;background:transparent;display:inline-flex;align-items:center"><span class="sw" aria-hidden="true"></span></button>`;
/** One setting: words left, control in a fixed column, when it applies on the right. */
export const setting = (name, text, control, when = '') => `<li class="mc-set" style="display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;min-height:58px;padding:8px 16px;border-top:1px solid ${v('outline-variant')}"><div style="flex:1 1 280px;min-width:0"><strong style="font-weight:600;font-size:14px">${name}</strong><br>${mut(text)}</div><div style="flex:0 1 290px;min-width:0;display:flex;align-items:center;gap:8px">${control}</div>${when ? `<span${when.trim() ? "" : ' class="mr-wide"'} style="width:112px;flex:none">${when}</span>` : ''}</li>`;
export const live = badge('Right away', 'ok');
export const restart = badge('After restart', 'warn');
export const newWorld = badge('New worlds', 'plain');
/** Column names over a list of rows. cells: [text, css] */
export const heads = (cells) => `<div class="mr-wide" aria-hidden="true" style="display:flex;gap:12px;align-items:center;min-height:34px;padding:0 16px;font-size:12px;font-weight:600;color:${v('on-surface-variant')};background:${v('surface-container')}">${cells.map(([t, c]) => `<span style="${c}">${t}</span>`).join('')}</div>`;
export const stage = (state, title, text, right = '') => `<li style="display:flex;align-items:center;gap:12px;min-height:50px;padding:6px 16px;border-top:1px solid ${v('outline-variant')}">${state === 'done' ? ic('check_circle', 20, 1, 'color:var(--add)') : state === 'now' ? spin(20) : state === 'bad' ? ic('error', 20, 1, 'color:var(--del)') : ic('radio_button_unchecked', 20, 0, `color:${v('outline')}`)}<span style="flex:1;min-width:0"><strong style="font-weight:600">${title}</strong>${text ? `<br>${mut(text)}` : ''}</span>${right ? mut(right) : ''}</li>`;
export const ul = (items) => `<ul style="list-style:none;margin:0;padding:0;margin-top:-1px">${Array.isArray(items) ? items.join('') : items}</ul>`;
export const empty = (icon, title, text, actions = '') => `<div style="display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start;padding:20px 16px">${ic(icon, 28, 0, `color:${v('primary')}`)}<div style="flex:1 1 280px;display:grid;gap:6px;justify-items:start"><strong style="font-weight:600;font-size:15px">${title}</strong><span style="font-size:14px;line-height:1.5;color:${v('on-surface-variant')};max-width:640px">${text}</span>${actions ? row(actions, { style: 'margin-top:6px' }) : ''}</div></div>`;
export const mark = (icon, tone = 'secondary-container') => `<span aria-hidden="true" style="width:34px;height:34px;border-radius:12px;display:grid;place-items:center;flex:none;background:${v(tone)};color:${v(`on-${tone}`)}">${ic(icon, 20)}</span>`;
