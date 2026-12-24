// Parts used by the personalisation boards, on top of lib.mjs.
import { ic, iconBtn, row, v } from './lib.mjs';

/** Turns a real function into the values of a board, so the logic is checked as code, not as text. */
/** helpers are named functions the logic calls. They travel with it. */
export const logic = (fn, ...helpers) => `...(() => { ${helpers.map((h) => h.toString()).join('\n')}\nreturn ${fn.toString()}; })()(s, this, set, flip),`;

/** One-time codes as in RFC 6238, from a base32 secret. */
export async function totp(secret, seconds, o = {}) {
  let bits = '';
  for (const c of secret.replace(/\s|=/g, '').toUpperCase()) bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0');
  const key = Uint8Array.from(bits.match(/.{8}/g) ?? [], (b) => parseInt(b, 2));
  const msg = new DataView(new ArrayBuffer(8)); msg.setUint32(4, Math.floor(seconds / (o.period ?? 30)));
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: o.hash ?? 'SHA-1' }, false, ['sign']);
  const h = new DataView(await crypto.subtle.sign('HMAC', k, msg)), n = o.digits ?? 6;
  return String((h.getUint32(h.getUint8(h.byteLength - 1) & 15) & 0x7fffffff) % 10 ** n).padStart(n, '0');
}
/** Draws the board again once a second while it is on the page. */
export function everySecond(self) {
  self.beat ??= setInterval(() => { if (self.root && !self.root.isConnected) clearInterval(self.beat); else self.setState({ now: Date.now() }); }, 1000);
}

let rid = 0;
/** A slider with its label on the left and its value on the right. name and on are value names. */
export const range = (label, name, on, min, max, step, o = {}) => {
  const id = `r${++rid}`;
  return `<div style="display:grid;grid-template-columns:${o.lw ?? 92}px minmax(0,1fr) ${o.vw ?? 64}px;align-items:center;gap:10px;min-height:36px"><label for="${id}" style="font-size:13px">${label}</label><input id="${id}" class="rg" type="range" min="${min}" max="${max}" step="${step}" value="{{ ${name} }}" onInput="{{ ${on} }}" onChange="{{ ${on} }}"${o.offIf ? ` disabled="{{ ${o.offIf} }}"` : ''}><output for="${id}" style="font-size:13px;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap">{{ ${o.text ?? name} }}${o.unit ?? ''}</output></div>`;
};
export const RANGE_CSS = `.rg{appearance:none;-webkit-appearance:none;width:100%;height:32px;margin:0;background:transparent;cursor:pointer}.rg::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:var(--md-sys-color-surface-container-highest);box-shadow:inset 0 0 0 1px var(--md-sys-color-outline-variant)}.rg::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;margin-top:-6px;border-radius:999px;border:0;background:var(--md-sys-color-primary)}.rg::-moz-range-track{height:6px;border-radius:3px;background:var(--md-sys-color-surface-container-highest)}.rg::-moz-range-thumb{width:18px;height:18px;border:0;border-radius:999px;background:var(--md-sys-color-primary)}.rg:disabled{opacity:.45;cursor:not-allowed}`;

/** A surface that floats beside what it belongs to. It has a shadow and no outline. */
export const floating = (label, title, body, o = {}) => `<section role="dialog" aria-label="${label}" class="float" style="min-width:0;border-radius:16px;background:${v('surface-container-high')};box-shadow:0 12px 36px rgba(0,0,0,.24);animation:pop .22s cubic-bezier(.2,0,0,1) both;${o.style ?? ''}"><header style="display:flex;align-items:center;gap:4px;min-height:52px;padding:6px 8px 6px 18px"><h2 style="margin:0;flex:1;min-width:0;font-size:16px;line-height:22px;font-weight:600">${title}</h2>${o.actions ?? ''}${iconBtn('close', o.close ?? 'Close', { on: o.onClose })}</header><div style="padding:0 18px 16px;display:grid;grid-template-columns:minmax(0,1fr);gap:${o.gap ?? 12}px">${body}</div></section>`;

/** A row of choices where one is on. items: [text, key]. Values is_<k> and to_<k> come from choices(). */
export const segments = (aria, items, prefix, o = {}) => `<div role="group" aria-label="${aria}" style="display:flex;flex-wrap:wrap;border:1px solid ${v('outline-variant')};border-radius:10px;overflow:hidden">${items.map(([t, k, i]) => `<button type="button" aria-pressed="{{ ${prefix}_${k} }}" onClick="{{ to_${prefix}_${k} }}" style="flex:1 1 auto;min-height:36px;padding:0 ${o.pad ?? 12}px;border:0;background:transparent;color:${v('on-surface-variant')};font:inherit;font-size:13px;font-weight:500;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap">${i ? ic(i, 16) : ''}${t}</button>`).join('')}</div>`;

export const small = (t, extra = '') => `<h3 style="margin:0;font-size:13px;line-height:18px;font-weight:600;${extra}">${t}</h3>`;
export const line = `border-top:1px solid ${v('outline-variant')}`;
/** The bottom row of a panel: quiet actions left, main action right. */
export const foot = (left, right) => row(`${left}<span style="flex:1"></span>${right}`, { style: `${line};padding-top:12px` });
