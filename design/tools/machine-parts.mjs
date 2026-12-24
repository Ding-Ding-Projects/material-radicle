// Parts shared by the Windows machine tool boards, on top of lib.mjs.
import { app, badge, btn, chip, code, head, help, ic, iconBtn, li, mut, note, panel, pre, row, subTabs, v } from './lib.mjs';
export const LINE = `1px solid ${v('outline-variant')}`;

/** Turns a real function into board values: fn(state, board, set, flip, data). */
export const logic = (fn, data) => `...(${fn.toString().replace(/\n\s*/g, ' ')})(s, this, set, flip, ${JSON.stringify(data ?? null)}),`;

/** The app frame on the Tools page. The rail gains one item, between Confusion and History. */
export function tools(tab, body, o = {}) {
  const page = app({ nav: 'Tools', tab, ...o }, body);
  if (page.includes('>Tools</a>')) return page;
  const item = `<a href="Machine-Tools.dc.html" aria-current="page" style="width:76px;min-height:50px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-decoration:none;font-size:12px;font-weight:650;color:${v('on-surface')}"><span style="width:48px;height:26px;border-radius:999px;display:grid;place-items:center;background:${v('secondary-container')};color:${v('on-secondary-container')}">${ic('handyman', 20, 1)}</span>Tools</a>`;
  const at = page.lastIndexOf('<a href', page.indexOf('>History</a>'));
  return page.slice(0, at) + item + page.slice(at);
}

export const SUITE = [['All tools', 'handyman', 0, 'Machine-Tools'], ['Virtual disks', 'hard_drive', 0, 'Virtual-Disks'], ['Test machines', 'desktop_windows', 0, 'Test-Machines'], ['Installer builder', 'deployed_code', 0, 'Installer-Studio'], ['Container sites', 'web', 0, 'Site-Projects']];
/** Page title plus the tabs of this suite. back: [label, board] puts a way back above the title. */
export const suite = (active, title, sub, actions = '', back) => `${back ? `<a href="${back[1]}.dc.html" class="hit" style="display:inline-flex;align-items:center;gap:4px;align-self:flex-start;min-height:24px;margin-bottom:-10px;font-size:13px;font-weight:600;text-decoration:none">${ic('arrow_back', 16)}${back[0]}</a>` : ''}${head(title, sub, actions)}
${back ? '' : subTabs('Machine tools', SUITE, active)}`;

/** A row of choices where exactly one is on. items: [key, text, icon]. Uses is_<k> and to_<k> with a prefix. */
export const pick = (aria, prefix, items) => `<div role="group" aria-label="${aria}" style="display:flex;flex-wrap:wrap;gap:8px">${items.map(([k, t, i]) => chip(t, `${prefix}_${k}`, `to_${prefix}_${k}`, { icon: i })).join('')}</div>`;
/** The values behind pick(). */
export const pickVals = (prefix, keys) => `...Object.fromEntries(${JSON.stringify(keys)}.flatMap((k) => [['${prefix}_' + k, s.${prefix} === k], ['to_${prefix}_' + k, set({ ${prefix}: k })]])),`;

/** Steps that finish one after another. Fill with stepVals. */
export const steps = (name) => `<ol style="list-style:none;margin:0;padding:0;margin-top:-1px"><sc-for list="{{ ${name} }}" as="x" hint-placeholder-count="5"><li style="display:flex;align-items:center;gap:12px;min-height:44px;padding:5px 16px;border-top:${LINE}"><span class="ms" aria-hidden="true" style="font-size:20px;{{ x.look }}">{{ x.icon }}</span><span style="flex:1 1 200px;min-width:0"><span style="font-weight:{{ x.weight }}">{{ x.t }}</span><span style="display:block;font-size:12.5px;line-height:17px;color:${v('on-surface-variant')}">{{ x.d }}</span></span><span style="font-size:13px;white-space:nowrap;color:${v('on-surface-variant')};font-variant-numeric:tabular-nums">{{ x.r }}</span></li></sc-for></ol>`;
/** items: [title, detail, result]. now: code for the index at work. stop: code that is true when that step failed. */
export const stepVals = (name, items, now, stop = 'false') => `${name}: ${JSON.stringify(items)}.map(([t, d, r], i) => { const n = ${now}, bad = i === n && (${stop}); return { t, d, r: i < n ? r : bad ? 'Failed' : i === n ? 'Now' : 'Waiting', icon: i < n ? 'check_circle' : bad ? 'error' : i === n ? 'progress_activity' : 'radio_button_unchecked', weight: i === n ? 650 : 500, look: i < n ? 'color:var(--add);font-variation-settings:"FILL" 1'.replace(/"/g, "'") : bad ? 'color:var(--del)' : i === n ? 'color:var(--md-sys-color-primary);animation:spin 1.2s linear infinite' : 'color:var(--md-sys-color-outline)' }; }),`;

/** What a step that needs Windows permission says before it runs. */
export const asks = (t) => note('shield', t, 'open', btn('What it runs', { kind: 'text', href: 'Windows-Approval.dc.html' }));

/** The same work as a script a person can copy. */
export const script = (text, title = 'The same as a script') => panel(title, `${pre(text, 'white-space:pre-wrap;overflow-wrap:anywhere')}`, { actions: btn('Copy', { kind: 'text', icon: 'content_copy' }) });

/** A bar made of parts. parts: [label, percent, colour, text colour]. */
export const partBar = (parts, h = 34) => `<div style="display:flex;gap:2px;height:${h}px;border-radius:8px;overflow:hidden;background:${v('surface-container-highest')};transform-origin:left;animation:grow .7s cubic-bezier(.2,0,0,1) both">${parts.map(([l, w, bg, fg]) => `<span style="width:${w}%;background:${bg};color:${fg ?? v('on-surface')};display:flex;align-items:center;padding:0 ${w < 6 ? 0 : 10}px;font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden">${w < 12 ? '' : l}</span>`).join('')}</div>`;

export const search = (label, bind, on, ph = '') => `<div style="flex:1 1 240px;max-width:460px;display:flex;align-items:center;gap:4px;min-height:42px;padding:0 4px 0 12px;border:1px solid ${v('outline')};border-radius:10px;background:${v('surface')}">${ic('search', 18)}<input aria-label="${label}" value="{{ ${bind} }}" onInput="{{ ${on} }}" onChange="{{ ${on} }}" placeholder="${ph || label}" style="flex:1;min-width:0;height:38px;border:0;outline-offset:4px;background:transparent;color:${v('on-surface')};font:inherit;font-size:14px"><a href="Regex-Builder.dc.html" aria-label="Build a pattern for this search" class="hit" style="width:34px;height:34px;flex:none;display:grid;place-items:center;border-radius:8px;color:${v('on-surface-variant')}">${ic('regular_expression', 20)}</a></div>`;

/** A path box with Browse and a small drop target beside it. */
export const path = (label, value, what = 'a folder', helpText = '') => `<div style="display:flex;flex-direction:column;gap:4px;min-width:0;flex:1 1 100%"><span style="font-size:13px;font-weight:600">${label}</span><div style="display:flex;flex-wrap:wrap;gap:8px"><input aria-label="${label}" value="${value}" style="flex:3 1 220px;min-width:0;min-height:42px;padding:0 12px;border:1px solid ${v('outline')};border-radius:8px;background:${v('surface')};color:${v('on-surface')};font-family:'Roboto Mono',monospace;font-size:13px">${btn('Browse', { kind: 'outlined' })}<span style="flex:1 1 130px;min-height:38px;padding:0 12px;border:1px dashed ${v('outline')};border-radius:8px;display:flex;align-items:center;gap:8px;font-size:13px;color:${v('on-surface-variant')};white-space:nowrap">${ic('place_item', 18)}Drop ${what}</span></div>${helpText ? `<span style="font-size:12.5px;line-height:1.4;color:${v('on-surface-variant')}">${helpText}</span>` : ''}</div>`;

/** The confirmation for work that cannot be undone: two keys, then a slider. State needs k1, k2, slide. */
export const hardConfirm = (o) => `<div class="mr-over" style="position:absolute;inset:0;z-index:20;background:rgba(10,10,20,.42);display:flex;align-items:flex-start;justify-content:center;padding:96px 12px 12px"><div role="dialog" aria-modal="true" aria-label="${o.title}" style="width:min(540px,100%);border-radius:20px;background:${v('surface-container-high')};box-shadow:0 20px 56px rgba(0,0,0,.32);animation:pop .22s cubic-bezier(.2,0,0,1) both;overflow:hidden"><div style="padding:20px 24px 22px;display:grid;grid-template-columns:minmax(0,1fr);gap:14px"><h2 style="margin:0;font-size:20px;line-height:26px;font-weight:600">${o.title}</h2>
<ul style="margin:0;padding:0 0 0 18px;display:grid;gap:4px;font-size:14px;line-height:1.45">${o.lost.map((x) => `<li>${x}</li>`).join('')}</ul>${o.first ?? ''}
<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${[['k1', o.key1 ?? 'I know what is lost'], ['k2', o.key2 ?? 'This is the right one']].map(([k, t]) => `<button type="button" aria-pressed="{{ ${k} }}" onClick="{{ flip_${k} }}" style="min-height:52px;padding:6px 12px;border:1px solid ${v('outline')};border-radius:12px;background:${v('surface')};color:${v('on-surface')};font:inherit;font-size:13.5px;font-weight:600;display:flex;align-items:center;gap:8px;text-align:left"><span class="ms" aria-hidden="true" style="font-size:20px;transform:rotate({{ ${k}turn }});transition:transform .3s cubic-bezier(.2,0,0,1)">key</span>${t}</button>`).join('')}</div>
<div style="display:grid;gap:6px"><label for="hc" style="font-size:13px;font-weight:600">{{ slideText }}</label><input id="hc" type="range" min="0" max="100" value="{{ slide }}" onInput="{{ setSlide }}" onChange="{{ setSlide }}" disabled="{{ locked }}" style="width:100%;height:32px;margin:0;accent-color:${v('error')}"></div>
<div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end">${btn('Stop and go back', { kind: 'outlined', on: o.close })}${btn(o.act, { kind: 'danger', offIf: 'unready', on: o.go })}</div></div></div></div>`;
export const hardVals = `k1: s.k1, k2: s.k2, flip_k1: () => this.setState({ k1: !s.k1, slide: 0 }), flip_k2: () => this.setState({ k2: !s.k2, slide: 0 }), k1turn: s.k1 ? '90deg' : '0deg', k2turn: s.k2 ? '90deg' : '0deg', slide: String(s.slide), setSlide: (e) => this.setState({ slide: +e.target.value }), locked: !(s.k1 && s.k2), unready: !(s.k1 && s.k2 && +s.slide >= 100), slideText: !(s.k1 && s.k2) ? 'Turn both keys to free the slider' : +s.slide >= 100 ? 'Ready' : 'Slide all the way to the right',`;
export const HARD = 'k1: false, k2: false, slide: 0';

/** An empty screen that is a row of real starting points, not a picture. */
export const starts = (title, items, foot = '') => panel(title, `<ul style="list-style:none;margin:0;padding:0;margin-top:-1px">${items.map(([i, t, d, action]) => li(`${ic(i, 20, 0, `color:${v('primary')}`)}<span style="flex:1 1 240px;min-width:0"><strong style="font-weight:600">${t}</strong><br>${mut(d)}</span>${action}`, { h: 58 })).join('')}</ul>${foot ? `<div style="padding:10px 16px;border-top:${LINE}">${help(foot)}</div>` : ''}`, { flush: true });
export const okLine = (t, d, r = '') => li(`${ic('check_circle', 20, 1, 'color:var(--add)')}<span style="flex:1 1 200px;min-width:0">${t}${d ? `<br>${mut(d, 'font-size:12.5px')}` : ''}</span>${r}`, { h: 44 });
export const badLine = (t, d, r = '') => li(`${ic('error', 20, 1, 'color:var(--del)')}<span style="flex:1 1 200px;min-width:0">${t}${d ? `<br>${mut(d, 'font-size:12.5px')}` : ''}</span>${r}`, { h: 44 });
export const p2 = v('primary-container'), onp2 = v('on-primary-container'), t2 = v('tertiary-container'), ont2 = v('on-tertiary-container'), s2 = v('secondary-container'), ons2 = v('on-secondary-container');

/** Rows with fixed columns on a wide screen that wrap on a phone. Use with GRID_CSS. */
export const GRID_CSS = '.g>:last-child:has(button,a){justify-self:end}.g{display:grid;gap:0 14px;align-items:center;width:100%}.g>*{min-width:0}.clip{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}@media (max-width:700px){.g{display:flex;flex-wrap:wrap;gap:4px 12px}.g>:first-child,.g>:has(>.mr-wide)+*{flex:1 1 100%}.g>:has(>.mr-wide){display:none}.g>:first-child:has(>.ms:only-child){flex:0 0 22px}.g>:has(>.ms:only-child)+*{flex:1 1 calc(100% - 40px)}.gh{display:none!important}}';
export const gridHead = (tpl, cells) => `<div class="g gh" style="grid-template-columns:${tpl};min-height:34px;padding:0 16px;font-size:12px;font-weight:600;color:${v('on-surface-variant')};background:${v('surface-container')}">${cells.map((c) => `<span>${c}</span>`).join('')}</div>`;
export const gridRow = (tpl, cells, o = {}) => `<${o.pick ? `button type="button" class="g row" aria-pressed="{{ ${o.on} }}" onClick="{{ ${o.pick} }}"` : 'div class="g row"'} style="grid-template-columns:${tpl};min-height:${o.h ?? 52}px;padding:6px 16px;border:0;border-top:${LINE};border-radius:0;background:transparent;color:inherit;font:inherit;font-size:14px;text-align:left">${cells.map((c) => `<span>${c}</span>`).join('')}</${o.pick ? 'button' : 'div'}>`;
export const two = (a, b) => `<strong style="font-weight:600;overflow-wrap:anywhere">${a}</strong><br><span style="font-size:12.5px;line-height:17px">${b}</span>`;
