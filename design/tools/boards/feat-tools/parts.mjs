// Parts shared by the on-device tool boards.
import { PAGES, app, btn, ic, iconBtn, subTabs, v } from '../../lib.mjs';

export const LINE = `1px solid ${v('outline-variant')}`;
export const MONO = `font-family:'Roboto Mono',ui-monospace,monospace`;

/** The app frame with Tools in the rail. The rail gains one item; every tool is a page inside it. */
export function tools(tab, body, o = {}) {
  const has = PAGES.some((p) => p[0] === 'Tools');
  if (!has) PAGES.splice(PAGES.findIndex((p) => p[0] === 'Confusion'), 0, ['Tools', 'construction', 'Tools-Home']);
  const html = app({ nav: 'Tools', tab, ...o }, body);
  if (!has) PAGES.splice(PAGES.findIndex((p) => p[0] === 'Tools'), 1);
  return html;
}
export const allTools = btn('All tools', { kind: 'text', icon: 'arrow_back', href: 'Tools-Home.dc.html' });
export const converterTabs = (on) => subTabs('File converter sections', [['Convert', 'sync_alt', 0, 'Converter'], ['Formats', 'category', 0, 'Converter-Formats'], ['PDF pages', 'picture_as_pdf', 0, 'Converter-PDF']], on);
export const base64Tabs = (on) => subTabs('Base64 sections', [['Text', 'notes', 0, 'Base64-Text'], ['Files', 'draft', 0, 'Base64-Files'], ['Data URLs', 'link', 0, 'Base64-Data-URL'], ['History', 'history', 0, 'Base64-History']], on);
export const typesTabs = (on) => subTabs('Types and JSON sections', [['Make types', 'data_object', 0, 'Types-Generate'], ['JSON editor', 'account_tree', 0, 'JSON-Editor'], ['Check and tidy', 'rule', 0, 'JSON-Check']], on);

/** A search box with its own pattern switch and a way into the regex builder. */
export const search = (label, o = {}) => `<div style="display:flex;align-items:center;flex:1 1 ${o.w ?? 240}px;min-width:0;min-height:42px;border:1px solid ${v('outline')};border-radius:12px;background:${v('surface')};padding-left:10px">${ic('search', 18, 0, `color:${v('on-surface-variant')}`)}<input aria-label="${label}" placeholder="${label}"${o.bind ? ` value="{{ ${o.bind} }}" onInput="{{ ${o.on} }}" onChange="{{ ${o.on} }}"` : ''} style="flex:1;min-width:0;height:40px;padding:0 8px;border:0;background:transparent;color:inherit;font:inherit;font-size:14px">${iconBtn('regular_expression', `Use a pattern in: ${label}`, { pressed: o.re ?? 'reOff', on: o.flip ?? 'nop', size: 36 })}<a class="hit" href="Regex-Builder.dc.html" aria-label="Regex builder for: ${label}" style="width:40px;height:40px;flex:none;display:grid;place-items:center;color:${v('on-surface-variant')}">${ic('build', 18)}</a></div>`;
/** The matching rule every search on these boards uses. A half-typed pattern matches nothing. */
export const HIT = `const hit = (q, re) => { if (!q) return () => true; if (!re) return (t) => t.toLowerCase().includes(q.toLowerCase()); try { const r = new RegExp(q, 'i'); return (t) => r.test(t); } catch { return () => false; } };`;

export const spin = (size = 20) => ic('progress_activity', size, 0, `color:${v('primary')};animation:spin 1.2s linear infinite`);
/** Where a file goes in. Compact: it is a control, not a poster. */
export const drop = (icon, title, sub, button, on) => `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:12px 14px;border:1px dashed ${v('outline')};border-radius:14px;background:${v('surface')}">${ic(icon, 26, 0, `color:${v('primary')}`)}<span style="flex:1 1 200px;min-width:0"><strong style="display:block;font-size:14px;font-weight:600">${title}</strong><span style="font-size:13px;color:${v('on-surface-variant')}">${sub}</span></span>${btn(button, { kind: 'outlined', icon: 'folder_open', on })}</div>`;
/** Single choice, side by side. items: [label, state name, handler]. */
export const seg = (aria, items, full) => `<div role="group" aria-label="${aria}" style="display:inline-flex;max-width:100%;overflow-x:auto;border:1px solid ${v('outline')};border-radius:999px">${items.map(([l, on, to, icon], n) => `<button type="button" aria-pressed="{{ ${on} }}" onClick="{{ ${to} }}" style="min-height:36px;padding:0 14px;border:0;${n ? `border-left:1px solid ${v('outline')};` : ''}background:transparent;color:${v('on-surface-variant')};font:inherit;font-size:13.5px;font-weight:600;white-space:nowrap;display:flex;align-items:center;justify-content:center;gap:6px;flex:${full ? 1 : 'none'}">${icon ? ic(icon, 18) : ''}${l}</button>`).join('')}</div>`;

// Phone parts: the same top bar and bottom bar as the other phone boards.
export const phoneTop = (t, back, acts = '') => `<header style="flex:none;min-height:56px;display:flex;align-items:center;gap:4px;padding:0 4px;background:${v('surface-container')}"><a href="${back}.dc.html" aria-label="Back" style="width:48px;height:48px;display:grid;place-items:center;color:inherit">${ic('arrow_back', 24)}</a><h1 style="margin:0;flex:1;min-width:0;font-size:18px;line-height:22px;font-weight:600">${t}</h1>${acts}</header>`;
export const phoneBottom = `<nav aria-label="Main" style="flex:none;height:64px;display:flex;background:${v('surface-container')};border-top:${LINE}">${[['Home', 'home', 'Main'], ['Repositories', 'folder_open', 'Repositories'], ['Inbox', 'inbox', 'Main'], ['Git', 'account_tree', 'Git'], ['More', 'menu', 'Tools-Home']].map(([n, i, h]) => `<a href="${h}.dc.html"${n === 'More' ? ' aria-current="page"' : ''} style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;text-decoration:none;font-size:12px;font-weight:${n === 'More' ? 650 : 500};color:${n === 'More' ? v('on-surface') : v('on-surface-variant')}"><span style="width:52px;height:28px;border-radius:999px;display:grid;place-items:center;${n === 'More' ? `background:${v('secondary-container')};color:${v('on-secondary-container')}` : ''}">${ic(i, 22)}</span>${n}</a>`).join('')}</nav>`;
export const phoneTabs = (items) => `<div role="tablist" aria-label="Sections" style="flex:none;display:flex;background:${v('surface-container')};border-bottom:${LINE}">${items.map(([l, on, to]) => `<button type="button" role="tab" aria-selected="{{ ${on} }}" onClick="{{ ${to} }}" style="flex:1;min-height:48px;border:0;background:transparent;color:inherit;font:inherit;font-size:14px;font-weight:600">${l}</button>`).join('')}</div>`;
export const sheet = (name, title, body, close) => `<sc-if value="{{ ${name} }}" hint-placeholder-val="{{ false }}"><div style="position:absolute;inset:0;z-index:10;background:color-mix(in srgb,var(--lit-ink) 34%,transparent);display:flex;align-items:flex-end"><section role="dialog" aria-modal="true" aria-label="${title}" style="width:100%;max-height:88%;overflow-y:auto;border-radius:20px 20px 0 0;background:${v('surface-container-high')};padding:6px 16px 16px;display:grid;gap:12px;animation:sheet .26s cubic-bezier(.2,0,0,1) both"><div style="display:flex;align-items:center"><h2 style="margin:0;flex:1;font-size:17px">${title}</h2>${iconBtn('close', 'Close', { size: 48, on: close, is: 22 })}</div>${body}</section></div></sc-if>`;

/** A drop-down bound to state. options: [value, label]. */
let pid = 0;
export const pick = (label, bind, on, options, o = {}) => { const id = `pk${++pid}`; return `<div style="flex:1 1 ${o.w ?? 180}px;min-width:0;display:flex;flex-direction:column;gap:4px"><label for="${id}" style="font-size:13px;font-weight:600">${label}</label><select id="${id}" value="{{ ${bind} }}" onChange="{{ ${on} }}" style="width:100%;min-height:42px;padding:0 10px;border:1px solid ${v('outline')};border-radius:12px;background:${v('surface')};color:${v('on-surface')};font:inherit;font-size:14px">${options.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>`; };
/** The result of a tool: wraps, scrolls inside itself, never pushes the page. */
export const result = (hole, o = {}) => `<div role="region" aria-label="${o.label ?? 'Result'}" tabindex="0" style="min-height:${o.min ?? 180}px;max-height:${o.max ?? 320}px;overflow:auto;padding:10px 12px;border-radius:12px;background:${v('surface-container-high')};${MONO};font-size:13px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere">${hole}</div>`;
/** Real Base64, so the boards show true output. The app does the same work in pieces, in a worker. */
export const B64 = String.raw`
        const toBytes = (t, e) => { if (e === 'utf-8') return { bytes: [...new TextEncoder().encode(t)] }; const out = []; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); if (e === 'latin1') { if (c > 255) return { bytes: [], bad: i, ch: String.fromCodePoint(t.codePointAt(i)) }; out.push(c); } else if (e === 'utf-16le') out.push(c & 255, c >> 8); else out.push(c >> 8, c & 255); } return { bytes: out }; };
        const wrap = (t, n) => (n > 0 ? t.match(new RegExp('.{1,' + n + '}', 'g')) ?? [] : [t]).join('\n');
        const encode = (bytes, o) => { let t = btoa(bytes.map((b) => String.fromCharCode(b)).join('')); if (o.kind === 'url') t = t.replace(/\+/g, '-').replace(/\//g, '_'); if (!o.pad) t = t.replace(/=+$/, ''); return wrap(t, o.kind === 'mime' ? 76 : o.kind === 'own' ? o.len : 0); };
        const decode = (t, o) => { const ok = o.kind === 'url' ? /[A-Za-z0-9_-]/ : /[A-Za-z0-9+/]/, space = /\s/; let clean = '';
          for (let i = 0; i < t.length; i++) { const c = t[i]; if (ok.test(c)) clean += c; else if (space.test(c) && (!o.strict || o.kind === 'mime' || o.kind === 'own')) continue; else if (c === '=' && !t.slice(i).replace(/[=\s]/g, '')) break; else return { bad: i, ch: space.test(c) ? 'a space or line break' : c }; }
          const pads = (t.match(/=/g) ?? []).length, need = (4 - (clean.length % 4)) % 4; if (need === 3) return { short: true }; if (o.strict && o.pad && pads !== need) return { pads, need };
          return { bytes: [...atob(clean.replace(/-/g, '+').replace(/_/g, '/'))].map((c) => c.charCodeAt(0)) }; };
        const toText = (bytes, e) => { try { return { text: new TextDecoder(e === 'latin1' ? 'windows-1252' : e, { fatal: true }).decode(new Uint8Array(bytes)) }; } catch { return { not: true }; } };
        const size = (n) => n + (n === 1 ? ' byte' : ' bytes');`;
