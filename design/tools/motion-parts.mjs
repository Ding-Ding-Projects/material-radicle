// Shared by the boards on the Motion page: the movement engine each board carries, the panels it can
// move, and the strip under each board with Replay and the exact timings.
import { badge, btn, chip, help, ic, mut, row, v } from './lib.mjs';

const LINE = `1px solid ${v('outline-variant')}`;
/** The same four curves as ui/src/motion-model.ts. */
export const CURVES = { Standard: [0.2, 0, 0, 1], Emphasized: [0.3, 0, 0.1, 1], Spring: [0.34, 1.56, 0.64, 1], Linear: [0, 0, 1, 1] };

/** Marks: data-m moves to its new place, data-s is shared by two pages, data-n is a number that rolls, data-b is a block that arrives with a page. */
export const METHODS = String.raw`  ease = { std: 'cubic-bezier(.2,0,0,1)', emph: 'cubic-bezier(.3,0,.1,1)', spring: 'cubic-bezier(.34,1.56,.64,1)', line: 'linear' };
  tempo() { return this.film ?? (this.state.slow ? 4 : 1); }
  still() { return !(this.props.motion ?? true) || matchMedia('(prefers-reduced-motion:reduce)').matches; }
  play(el, frames, ms, o = {}) {
    if (!el || this.still()) return null;
    const t = this.tempo(), a = el.animate(frames, { duration: ms * t, delay: (o.delay ?? 0) * t, easing: o.ease ?? this.ease.std, fill: 'both' });
    a.id = o.id ?? 'move';
    a.finished.then(() => { a.cancel(); o.end?.(); }, () => o.end?.());
    return a;
  }
  /* Copies of things that have left are drawn here, above the page. They take no clicks. */
  layer() {
    if (!this.over?.isConnected) { this.over = document.createElement('div'); this.over.className = 'mr mlayer'; this.over.setAttribute('aria-hidden', 'true'); this.over.inert = true; document.body.append(this.over); }
    this.over.dataset.dark = this.root.dataset.dark; this.over.style.setProperty('--accent', this.root.style.getPropertyValue('--accent')); this.over.style.height = this.root.offsetHeight + 'px';
    return this.over;
  }
  place(copy, r) { Object.assign(copy.style, { position: 'absolute', margin: 0, left: r.left + scrollX + 'px', top: r.top + scrollY + 'px', width: r.width + 'px', height: r.height + 'px' }); this.layer().append(copy); return copy; }
  ghost(el) { return this.place(el.cloneNode(true), el.getBoundingClientRect()); }
  seen(r) { return r.bottom > -60 && r.top < innerHeight + 60; }
  delta(from, to, fit) {
    if (fit === 'text') return 'translate(' + (from.left - to.left) + 'px,' + (from.top + from.height / 2 - to.top - to.height / 2) + 'px) scale(' + from.width / to.width + ')';
    return 'translate(' + (from.left - to.left) + 'px,' + (from.top - to.top) + 'px)' + (fit === 'box' ? ' scale(' + from.width / to.width + ',' + from.height / to.height + ')' : '');
  }
  fly(el, from, to, ms, o = {}) {
    const fit = el.dataset.fit, origin = fit === 'text' ? '0 50%' : '0 0';
    return this.play(el, [{ transform: this.delta(from, to, fit), transformOrigin: origin, ...(o.from ?? {}) }, { transform: 'none', transformOrigin: origin, ...(o.to ?? {}) }], ms, o);
  }
  /* First, last, invert, play. Boxes are read where they are drawn now, so a new move starts from the middle of an old one. */
  move(patch, plan = {}) {
    if (this.still()) { this.setState(patch); return; }
    const was = new Map();
    this.root.querySelectorAll('[data-m],[data-n],[data-s]').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !this.seen(r)) return;
      const key = el.dataset.m ? 'm' + el.dataset.m : el.dataset.n ? 'n' + el.dataset.n : 's' + el.dataset.s;
      if (key[0] === 's' && !(plan.share && el.dataset.s.startsWith(plan.share))) return;
      was.set(key, { r, text: el.textContent, alpha: getComputedStyle(el).opacity, copy: key[0] === 'n' || el.hasAttribute('data-row') ? el.cloneNode(true) : null });
    });
    plan.before?.();
    this.plan = { was, ...plan };
    this.setState(patch);
  }
  settle() {
    const p = this.plan;
    if (!p) return;
    this.plan = null;
    this.root.getAnimations({ subtree: true }).filter((a) => a.id === 'move').forEach((a) => a.cancel());
    clearTimeout(this.down); this.down = setTimeout(() => this.root.querySelectorAll('[data-over]').forEach((x) => x.removeAttribute('data-over')), 340 * this.tempo());
    const now = [...this.root.querySelectorAll('[data-m],[data-n],[data-s]')].map((el) => ({ el, r: el.getBoundingClientRect() })), shift = new Map();
    const into = p.into ? this.root.querySelector(p.into)?.getBoundingClientRect() : null;
    let n = 0;
    for (const { el, r } of now) {
      const key = el.dataset.m ? 'm' + el.dataset.m : el.dataset.n ? 'n' + el.dataset.n : 's' + el.dataset.s, old = p.was.get(key);
      p.was.delete(key);
      if (!r.width || (!this.seen(r) && !(old && this.seen(old.r)))) continue;
      if (key[0] === 'n') { if (old && old.text !== el.textContent) this.roll(el, old, r); continue; }
      if (key[0] === 's') { if (old) this.fly(el, old.r, r, p.ms ?? 320, { ease: this.ease.emph, from: el.dataset.tint === undefined ? {} : { opacity: 1 }, to: el.dataset.tint === undefined ? {} : { opacity: 0 } }); continue; }
      const up = shift.get(el.parentElement?.closest('[data-m]')) ?? [0, 0];
      if (old) {
        const from = { left: old.r.left - up[0], top: old.r.top - up[1], width: old.r.width, height: old.r.height };
        shift.set(el, el.dataset.fit ? up : [old.r.left - r.left, old.r.top - r.top]);
        const same = Math.abs(from.left - r.left) + Math.abs(from.top - r.top) < 1 && (!el.dataset.fit || Math.abs(old.r.width - r.width) + Math.abs(old.r.height - r.height) < 1);
        const flying = p.flying?.includes(el.dataset.m);
        if (flying) { el.setAttribute('data-fly', ''); el.closest('section')?.setAttribute('data-up', ''); el.style.setProperty('--fly', (p.ms ?? 260) * this.tempo() + 'ms'); }
        el.toggleAttribute('data-over', !flying && el.hasAttribute('data-row') && from.top > r.top + 1);
        if (!same || old.alpha < 1) this.fly(el, from, r, p.flying ? p.flyMs ?? 320 : p.ms ?? 260, { ease: p.flying ? this.ease.emph : p.ease ?? this.ease.std, from: { opacity: old.alpha }, to: { opacity: 1 }, end: flying ? () => { el.removeAttribute('data-fly'); if (!this.root.querySelector('[data-fly]')) this.root.querySelectorAll('[data-up]').forEach((x) => x.removeAttribute('data-up')); } : undefined });
      } else if (!p.quiet && !el.dataset.fit) {
        const from = p.outof ? { transform: this.delta(p.outof, r) + ' scale(1,' + Math.min(1, p.outof.height / r.height) + ')', opacity: 0 } : { transform: 'translateY(-8px)', opacity: 0 };
        this.play(el, [from, { transform: 'none', opacity: 1 }], p.outof ? 320 : 200, { delay: Math.min(n++, 6) * 30 + (p.outof ? 0 : 60), ease: p.outof ? this.ease.emph : this.ease.std });
      }
    }
    let g = 0;
    for (const [key, old] of p.was) {
      if (key[0] !== 'm' || !old.copy || p.quiet) continue;
      const c = this.place(old.copy, old.r); c.setAttribute('data-gone', '');
      if (into) { c.querySelectorAll('button').forEach((x) => x.remove()); [...c.children].slice(2).forEach((x) => x.remove()); [...c.children].forEach((x) => { x.style.flex = 'none'; }); c.style.width = 'auto'; c.style.whiteSpace = 'nowrap'; }
      if (into) this.play(c, [{ transform: 'none', transformOrigin: '0 50%', opacity: 1 }, { opacity: 1, offset: 0.6 }, { transform: 'translate(' + (into.left + 36 - old.r.left) + 'px,' + (into.top + into.height / 2 - old.r.top - old.r.height / 2) + 'px) scale(.8)', transformOrigin: '0 50%', opacity: 0 }], 320, { ease: this.ease.emph, delay: g++ * 30, end: () => c.remove() });
      else this.play(c, [{ opacity: 1 }, { opacity: 0 }], 120, { end: () => c.remove() });
    }
    if (p.pop) this.grow(p.pop);
    p.after?.();
  }
  /* A changed number: the old one leaves upwards when it grew, downwards when it shrank. */
  roll(el, old, r) {
    const up = parseFloat(el.textContent.replace(/[^\d.]/g, '')) >= parseFloat(old.text.replace(/[^\d.]/g, '')) ? 1 : -1, c = this.place(old.copy, old.r);
    this.play(c, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(' + -10 * up + 'px)', opacity: 0 }], 200, { end: () => c.remove() });
    this.play(el, [{ transform: 'translateY(' + 10 * up + 'px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200);
  }
  /* A list row becomes the header of the page it opens, and the other way round. */
  open(key, patch, back) {
    let page, near = 0;
    this.move(patch, { share: key + ':', ms: back ? 280 : 320, quiet: true,
      before: () => {
        const el = this.root.querySelector('[data-page]');
        near = el.querySelector('[data-s="' + key + ':title"]')?.getBoundingClientRect().top ?? 0;
        page = this.ghost(el);
        page.querySelectorAll('[data-s^="' + key + ':"]').forEach((x) => { x.style.visibility = 'hidden'; });
        if (!back) page.querySelectorAll('[data-row]').forEach((x) => { const y = x.getBoundingClientRect().top; if (x.dataset.m !== key) this.play(x, [{ transform: 'none' }, { transform: 'translateY(' + (y < near ? -20 : 20) + 'px)' }], 140); });
        this.play(page, [{ opacity: 1 }, { opacity: 0 }], back ? 90 : 140, { ease: 'linear', end: () => page.remove() });
      },
      after: () => {
        const el = this.root.querySelector('[data-page]'), row = el.querySelector('[data-row][data-m="' + key + '"]'), top = row?.getBoundingClientRect().top;
        if (back && row) {
          row.setAttribute('data-fly', ''); setTimeout(() => row.removeAttribute('data-fly'), 300 * this.tempo());
          el.querySelectorAll('[data-row]').forEach((x) => { const y = x.getBoundingClientRect().top; if (x !== row && this.seen(x.getBoundingClientRect())) this.play(x, [{ transform: 'translateY(' + (y < top ? -20 : 20) + 'px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 240, { delay: 60 }); });
          row.querySelectorAll('[data-rest]').forEach((x) => this.play(x, [{ opacity: 0 }, { opacity: 1 }], 160, { delay: 120 }));
        }
        [...el.querySelectorAll('[data-b]')].filter((x) => !row || !x.contains(row)).forEach((x, i) => this.play(x, [{ transform: back ? 'none' : 'translateY(12px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, { delay: 'late' in x.dataset ? 200 : 40 + Math.min(i, 5) * 30 }));
      } });
  }
  /* Neighbouring pages: the old one leaves against the direction of travel and the new one follows it in. */
  slide(sel, patch, dir, far = 40) {
    let c;
    this.move(patch, { ms: 260, ease: this.ease.emph, quiet: true,
      before: () => { const box = this.root.querySelector(sel); c = this.ghost(box); this.play(c, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(' + -dir * far * 0.6 + 'px)', opacity: 0 }], 110, { end: () => c.remove() }); },
      after: () => this.play(this.root.querySelector(sel), [{ transform: 'translateX(' + dir * far + 'px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, { delay: 50 }) });
  }
  /* A surface grows out of the control that opened it and goes back into it. */
  from = {};
  show(name, e, patch) { const el = e?.currentTarget ?? e?.target; this.from[name] = { el, r: el?.getBoundingClientRect(), t: el?.getAttribute?.('aria-label') }; this.move(patch, { pop: name }); }
  grow(name) {
    const el = this.root.querySelector('[data-pop="' + name + '"]'), f = this.from[name];
    if (!el) return;
    const ms = +el.dataset.ms || 260, skin = el.querySelector('[data-skin]'), r = skin.getBoundingClientRect();
    if (f?.r) this.play(skin, [{ transform: this.delta(f.r, r, 'box'), transformOrigin: '0 0', opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: 'none', transformOrigin: '0 0', opacity: 1 }], ms, { ease: this.ease.emph });
    this.play(el.querySelector('[data-inner]'), [{ transform: 'translateY(8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], ms * 0.5, { delay: ms * 0.6 });
    this.play(this.root.querySelector('[data-scrim="' + name + '"]'), [{ opacity: 0 }, { opacity: 1 }], ms * 0.7, { ease: 'linear' });
  }
  hide(name, patch, plan = {}) {
    const f = this.from[name], el = this.root.querySelector('[data-pop="' + name + '"]');
    this.move(patch, { ...plan, before: () => {
      if (!el) return;
      const scrim = this.root.querySelector('[data-scrim="' + name + '"]'), to = f?.el?.isConnected ? f.el.getBoundingClientRect() : f?.r;
      if (scrim) { const s = scrim.cloneNode(false); this.place(s, scrim.getBoundingClientRect()); this.play(s, [{ opacity: 1 }, { opacity: 0 }], 160, { ease: 'linear', end: () => s.remove() }); }
      const c = this.ghost(el), skin = c.querySelector('[data-skin]'), r = skin.getBoundingClientRect();
      this.play(c.querySelector('[data-inner]'), [{ opacity: 1 }, { opacity: 0 }], 50, { ease: 'linear', end: () => { c.querySelector('[data-inner]').style.visibility = 'hidden'; } });
      this.play(skin, [{ transform: 'none', transformOrigin: '0 0', opacity: 1 }, { opacity: 1, offset: 0.6 }, { transform: to ? this.delta(to, r, 'box') : 'none', transformOrigin: '0 0', opacity: 0 }], 180, { delay: 30, ease: this.ease.emph, end: () => c.remove() });
    } });
    if (f?.el?.isConnected) f.el.focus?.({ preventScroll: true });
  }
  /* Replay presses the real controls. A ring shows where. */
  find(name) { return [...this.root.querySelectorAll('button,a')].find((b) => { if (b.getAttribute('aria-label') === name) return true; const c = b.cloneNode(true); c.querySelectorAll('.ms').forEach((x) => x.remove()); return c.textContent.trim() === name; }); }
  tap(name) {
    const b = this.find(name);
    if (!b) return;
    const r = b.getBoundingClientRect();
    if (!this.still()) { const d = document.createElement('i'); d.className = 'mtap'; this.place(d, { left: r.left + r.width / 2 - 17, top: r.top + r.height / 2 - 17, width: 34, height: 34 }); this.play(d, [{ transform: 'scale(.5)', opacity: 0.9 }, { transform: 'scale(1.25)', opacity: 0 }], 420, { id: 'ring', end: () => d.remove() }); }
    b.click();
  }
  /* Any press by a person takes over from Replay. */
  async run(steps) {
    const take = (this.take = {});
    if (!this.watching) { this.watching = true; addEventListener('pointerdown', (e) => { if (e.isTrusted) this.take = null; }, true); }
    for (const [ms, what] of steps) { await new Promise((r) => setTimeout(r, ms * this.tempo())); if (this.take !== take) return; typeof what === 'string' ? this.tap(what) : what(); }
  }
  /* Clears the page back to its start with nothing moving. */
  reset(state) { this.take = null; this.plan = null; this.root.getAnimations({ subtree: true }).filter((a) => a.id === 'move').forEach((a) => a.cancel()); this.over?.replaceChildren(); this.setState(state); }
`;

export const MOTION_CSS = `.mr-main section{animation:none!important}
.mlayer{position:absolute;top:0;left:0;right:0;overflow:hidden;pointer-events:none;z-index:60;font-family:'Roboto Flex',system-ui,sans-serif;font-size:14px;color:var(--md-sys-color-on-surface)}.mlayer *{animation:none!important;transition:none!important}
.mtap{border-radius:99px;background:color-mix(in srgb,var(--accent) 45%,transparent);border:2px solid var(--accent)}
.pbg{position:absolute;inset:0;border:1px solid var(--md-sys-color-outline-variant);border-radius:20px;background:var(--md-sys-color-surface-container-low);pointer-events:none}
.mp{position:relative;min-width:0}.mp>:not(.pbg){position:relative}.mp ul{list-style:none;margin:0;padding:0}[data-up]{z-index:4}.mrow[data-over]{z-index:2}.mp ul:last-child>.mrow:last-child{border-radius:0 0 11px 11px;margin-bottom:1px}.bare .mrow:first-child{border-top-color:transparent;border-radius:11px 11px 0 0}.bare ul{padding-top:1px}
.mrow{position:relative;margin:0 1px;background:var(--md-sys-color-surface-container-low);display:flex;align-items:center;gap:12px;padding:6px 16px;border-top:1px solid var(--md-sys-color-outline-variant)}
.mrow[data-fly]{z-index:5;background:var(--md-sys-color-surface-container-low);border-radius:12px}
.mrow[data-fly]::after{content:'';position:absolute;inset:0;border-radius:12px;box-shadow:0 6px 18px rgba(0,0,0,.2);pointer-events:none;animation:lift var(--fly,320ms) ease-in-out both}
@keyframes lift{0%,100%{opacity:0}40%{opacity:1}}
.mlayer .mrow[data-gone]{background:var(--md-sys-color-surface-container-low);border-radius:12px}
.tint{position:absolute!important;inset:0;border-radius:20px;background:var(--md-sys-color-secondary-container);opacity:0;z-index:-1;pointer-events:none}
.tl{border:0;padding:0;background:transparent;color:inherit;font:inherit;font-weight:600;text-align:left;min-height:24px}.tl:hover{text-decoration:underline}
[data-n]{display:inline-block;font-variant-numeric:tabular-nums}
[data-pop]{position:absolute;z-index:22}[data-skin]{position:absolute;inset:0;border-radius:30px;background:var(--md-sys-color-surface-container-high);box-shadow:0 12px 36px rgba(0,0,0,.24)}[data-inner]{position:relative}
[data-scrim]{position:absolute;inset:0;z-index:21;background:color-mix(in srgb,var(--lit-ink) 34%,transparent)}
.mtoast{position:absolute;left:0;right:0;bottom:20px;z-index:19;display:flex;justify-content:center;pointer-events:none}.mtoast>div{pointer-events:auto;display:flex;align-items:center;gap:4px;min-height:48px;padding:0 6px 0 16px;border-radius:20px;background:var(--md-sys-color-inverse-surface);color:var(--md-sys-color-inverse-on-surface);font-size:14px;animation:toast .22s cubic-bezier(.2,0,0,1) backwards}.mtoast button{min-height:40px;border:0;background:transparent;color:inherit;font:inherit;font-weight:650;text-decoration:underline;padding:0 10px}
@keyframes toast{from{transform:translateY(16px);opacity:0}}
.spec{width:100%;min-width:980px;border-collapse:collapse;font-size:13px;line-height:1.4}.spec th{font-size:12px;font-weight:600;text-align:left;padding:6px 12px 6px 0;color:var(--md-sys-color-on-surface-variant)}.spec td{padding:7px 12px 7px 0;border-top:1px solid var(--md-sys-color-outline-variant);vertical-align:top}
@media (max-width:700px){.spec-box{padding:16px!important}.mrow{flex-wrap:wrap}}
`;

/** A panel whose outline can change size while its rows move. */
export const mpanel = (id, title, rows, o = {}) => `<section class="mp${title ? '' : ' bare'}" data-m="p-${id}"${o.b ? ' data-b' : ''}${o.style ? ` style="${o.style}"` : ''}><span class="pbg" data-m="bg-${id}" data-fit="box"></span>${title ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:48px;padding:6px 12px 6px 16px"><h2 style="margin:0;font-size:16px;line-height:22px;font-weight:600">${title}</h2>${o.count ? mut(o.count) : ''}<span style="flex:1"></span>${o.actions ?? ''}</div>` : ''}${rows}</section>`;
export const each = (list, as, html, n = 3) => `<sc-for list="{{ ${list} }}" as="${as}" hint-placeholder-count="${n}">${html}</sc-for>`;
export const num = (id, bind) => `<span data-n="${id}">{{ ${bind} }}</span>`;
export const pop = (name, aria, style, inner, o = {}) => `${o.scrim === false ? '' : `<div data-scrim="${name}"></div>`}<div data-pop="${name}" data-ms="${o.ms ?? 260}" role="${o.role ?? 'dialog'}" aria-label="${aria}" style="${style}"><span data-skin${o.r ? ` style="border-radius:${o.r}"` : ''}></span><div data-inner>${inner}</div></div>`;
export const toast = `<sc-if value="{{ hasToast }}" hint-placeholder-val="{{ false }}"><div class="mtoast" role="status"><div data-toast>{{ toastText }}<button type="button" onClick="{{ undo }}">Undo</button></div></div></sc-if>`;
/** The app part of a board, so a dialog covers the app and not the timings under it. */
export const stage = (html) => `<div style="position:relative;flex:1 0 auto;min-height:780px;display:flex;flex-direction:column;overflow:hidden">${html}</div>`;

const curve = (n) => (CURVES[n] ? `${n}<br>${mut(CURVES[n].join(', '), 'font-size:12px;white-space:nowrap')}` : n);
/** rows: movement, when, kind in the animation editor, length, delay and stagger, curve, what changes. A kind that starts with + is new. */
export const spec = (rows, lines) => `<section class="spec-box" aria-label="Timings" style="position:relative;z-index:30;padding:14px 24px 24px;border-top:1px dashed ${v('outline')};background:${v('surface')};display:grid;grid-template-columns:minmax(0,1fr);gap:10px">
${row(`${mut('On this board only')}${btn('Replay', { icon: 'replay', on: 'replay' })}${chip('Slow, 4 times', 'slow', 'flipSlow')}`)}
<div style="overflow-x:auto"><table class="spec"><thead><tr>${['Movement', 'Starts when', 'Animation in Settings', 'Length', 'Delay, row by row', 'Curve', 'What changes'].map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(([a, b, k, d, s, c, w]) => `<tr><td style="font-weight:600">${a}</td><td>${b}</td><td style="white-space:nowrap">${k[0] === '+' ? `${k.slice(1)} ${badge('New', 'open')}` : k}</td><td style="white-space:nowrap">${d}</td><td>${s}</td><td>${curve(c)}</td><td>${w}</td></tr>`).join('')}</tbody></table></div>
${help(lines)}</section>`;
export const SPEC_VALS = `slow: !!s.slow, flipSlow: flip('slow'), hasToast: !!s.toast, toastText: s.toast ?? '', undo: () => this.undoing?.(),`;
export const board = (b) => ({ page: 'motion', ...b, methods: METHODS + (b.methods ?? ''), css: MOTION_CSS + (b.css ?? ''), vals: `${SPEC_VALS}\n${b.vals}` });
