// <mr-select>: the one dropdown used everywhere (web app, desktop app, deploy app, landing page).
// A button that opens a listbox with a search bar and a regex switch. Framework free, so any page
// can use it: set .options = [{ value, label, hint? }] and .value, listen for "change".
//
// Keyboard: Enter/Space/ArrowDown opens; in the list, ArrowUp/ArrowDown/Home/End/PageUp/PageDown
// move, Enter picks, Escape closes and returns focus, typing goes to the search bar. Alt+R toggles
// regex. A broken pattern says so and keeps the last good result. The list never covers the screen.

export interface SelectOption { value: string; label: string; hint?: string; disabled?: boolean }

const CSS = `
:host { display: inline-block; position: relative; min-width: 180px; max-width: 100%; font: inherit; color: var(--md-sys-color-on-surface, #1b1b1f); }
:host([block]) { display: block; }
:host(:not([hide-label], [plain])) { padding-top: var(--mr-select-lead, 8px); }
.field { position: relative; display: flex; flex-direction: column; }
/* Material's outlined field: the label sits in a gap in the outline. */
:host([hide-label]) .lab { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.lab { position: absolute; z-index: 1; top: -8px; left: 16px; max-width: calc(100% - 32px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; pointer-events: none; font-size: 12px; line-height: 16px; color: var(--md-sys-color-on-surface-variant, #444746); }
fieldset { position: absolute; inset: -5px 0 0; margin: 0; padding: 0 12px; min-width: 0; border: 1px solid var(--md-sys-color-outline, #747775); border-radius: var(--mr-select-radius, 4px); pointer-events: none; }
legend { height: 11px; max-width: 100%; padding: 0; font-size: 12px; visibility: hidden; white-space: nowrap; overflow: hidden; }
legend span { padding: 0 4px; }
:host([hide-label]) legend, .bare legend { padding: 0; width: 0; } :host([hide-label]) legend span, .bare legend span { display: none; }
button.trigger { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 12px; width: 100%; min-height: var(--mr-select-height, 56px); padding: 8px 12px 8px 16px; cursor: pointer; font-size: 16px; line-height: 24px; border-radius: var(--mr-select-radius, 4px); }
:host([hide-label]) button.trigger, .bare button.trigger { min-height: 48px; }
button.trigger:hover { background: color-mix(in srgb, var(--md-sys-color-on-surface, #1f1f1f) 5%, transparent); }
button.trigger:hover ~ fieldset { border-color: var(--md-sys-color-on-surface, #1f1f1f); }
button.trigger:focus-visible ~ fieldset, :host([open]) fieldset { border: 2px solid var(--md-sys-color-primary, #0b57d0); padding: 0 11px; }
button.trigger:focus-visible ~ .lab, :host([open]) .lab { color: var(--md-sys-color-primary, #0b57d0); }
.val { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.placeholder { color: var(--md-sys-color-on-surface-variant, #46464f); }
.chev { flex: none; width: 24px; height: 24px; transition: transform .35s cubic-bezier(.42,1.67,.21,.9); fill: currentColor; }
:host([open]) .chev { transform: rotate(180deg); }
.pop { position: fixed; z-index: 1000; display: flex; flex-direction: column; min-width: 240px; max-width: min(520px, 94vw); overflow: hidden;
  border-radius: 16px; background: var(--float, var(--md-sys-color-surface-container, #f0f4f9)); -webkit-backdrop-filter: var(--frost, none); backdrop-filter: var(--frost, none); color: var(--md-sys-color-on-surface, #1f1f1f);
  box-shadow: var(--lift-2, 0 1px 2px rgb(0 0 0 / .3), 0 2px 6px 2px rgb(0 0 0 / .15)); transform-origin: top center; animation: drop .3s cubic-bezier(.38,1.21,.22,1) both; }
.pop.up { transform-origin: bottom center; }
.bar { display: flex; gap: 4px; align-items: center; margin: 4px 4px 0; padding: 0 4px 0 0; border-radius: 22px; background: var(--md-sys-color-surface-container-highest, #dde3ea); }
.bar:focus-within { box-shadow: inset 0 0 0 2px var(--md-sys-color-primary, #0b57d0); }
.bar input { flex: 1; min-width: 0; min-height: 44px; padding: 0 8px 0 16px; border: 0; border-radius: 22px; outline: none; background: transparent; color: inherit; font: inherit; font-size: 14px; }
.rx { all: unset; cursor: pointer; min-width: 40px; height: 36px; display: grid; place-items: center; border-radius: 18px; font-family: ui-monospace, monospace; font-weight: 500; font-size: 13px; }
.rx[aria-pressed="true"] { background: var(--md-sys-color-primary, #0b57d0); color: var(--md-sys-color-on-primary, #fff); border-color: transparent; }
.rx:focus-visible { outline: 2px solid var(--md-sys-color-primary, #0b57d0); }
.msg { padding: 6px 12px; font-size: 12px; color: var(--md-sys-color-on-surface-variant, #46464f); }
.msg.bad { color: var(--md-sys-color-error, #b3261e); }
[role="listbox"] { list-style: none; margin: 0; padding: 4px; display: grid; gap: 2px; overflow: auto; max-height: var(--mr-list-max, 320px); }
[role="option"] { display: flex; flex-direction: column; justify-content: center; gap: 2px; min-height: 44px; box-sizing: border-box; padding: 8px 16px; border-radius: 4px; font-size: 14px; line-height: 20px; font-weight: 500; cursor: pointer; scroll-margin: 6px; }
[role="option"]:first-child { border-radius: 12px 12px 4px 4px; } [role="option"]:last-child { border-radius: 4px 4px 12px 12px; }
[role="option"] .hint { font-size: 12px; color: var(--md-sys-color-on-surface-variant, #46464f); }
[role="option"].active { outline: 2px solid var(--md-sys-color-primary, #0b57d0); outline-offset: -2px; }
[role="option"]:hover { background: color-mix(in srgb, var(--md-sys-color-on-surface, #1b1b1f) 8%, transparent); }
[role="option"][aria-selected="true"] { background: var(--md-sys-color-tertiary-container, #c4eed0); color: var(--md-sys-color-on-tertiary-container, #0f5223); border-radius: 12px; }
[role="option"][aria-disabled="true"] { opacity: .45; cursor: not-allowed; }
mark { background: color-mix(in srgb, var(--md-sys-color-tertiary, #7b5367) 28%, transparent); color: inherit; border-radius: 3px; }
.empty { padding: 14px 12px; color: var(--md-sys-color-on-surface-variant, #46464f); font-size: 14px; }
.count { margin-left: auto; font-size: 12px; color: var(--md-sys-color-on-surface-variant, #46464f); font-variant-numeric: tabular-nums; }
@keyframes drop { from { opacity: 0; transform: scaleY(.85) translateY(-6px); } }
:host([plain]) .lab { position: static; } :host([plain]) button.trigger { border: 1px solid; min-height: 40px; }
:host([plain]) button.trigger, :host([plain]) .pop, :host([plain]) .bar input, :host([plain]) .rx, :host([plain]) [role="option"] { border-radius: 2px; box-shadow: none; animation: none; transition: none; }
@media (prefers-reduced-motion: reduce) { .pop, .chev, button.trigger { animation: none; transition: none; } }
`;

/** The words the list shows. They follow the page's language; a page with its own wording sets `.words`. */
export interface SelectWords { search: string; choose: string; regex: string; bad: string; nothing: string; nothingRegex: string; choices: (n: number) => string; match: (n: number, total: number) => string }
const EN: SelectWords = { search: 'Search', choose: 'Choose…', regex: 'Use a regular expression', bad: 'That pattern does not work',
  nothing: 'Nothing matches. Try fewer letters.', nothingRegex: 'Nothing matches. Try fewer letters or turn regex off.',
  choices: (n) => (n === 1 ? '1 choice' : `${n} choices`), match: (n, total) => `${n} of ${total} match` };
const YUE: SelectWords = { search: '搜尋', choose: '請揀…', regex: '用規則表達式', bad: '呢個規則寫法唔得',
  nothing: '搵唔到。試下打少啲字。', nothingRegex: '搵唔到。試下打少啲字，或者熄咗規則表達式。',
  choices: (n) => `有 ${n} 個選擇`, match: (n, total) => `${total} 項入面有 ${n} 項啱` };

let uid = 0;
const yue = () => /^(zh|yue)/i.test(document.documentElement.lang);
const words = (en: string, zh: string) => (yue() ? zh : en);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** Matches options against the search text. Returns the list and, for a broken pattern, the reason. */
export function filterOptions(options: SelectOption[], query: string, regex: boolean): { list: SelectOption[]; error?: string; re?: RegExp } {
  if (!query) return { list: options };
  let re: RegExp;
  try {
    re = regex ? new RegExp(query, 'i') : new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  } catch (e) {
    return { list: options, error: e instanceof Error ? e.message : String(e) };
  }
  return { list: options.filter((o) => re.test(o.label) || re.test(o.value) || (o.hint ? re.test(o.hint) : false)), re };
}

function marked(text: string, re?: RegExp): string {
  if (!re) return esc(text);
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  let out = '', last = 0;
  for (const m of text.matchAll(g)) {
    if (!m[0]) break;
    out += esc(text.slice(last, m.index)) + `<mark>${esc(m[0])}</mark>`;
    last = (m.index ?? 0) + m[0].length;
  }
  return out + esc(text.slice(last));
}

export class MrSelect extends HTMLElement {
  static get observedAttributes() { return ['label', 'name', 'value', 'placeholder', 'disabled']; }
  private _options: SelectOption[] = [];
  private _value = '';
  private _words: Partial<SelectWords> = {};
  set words(v: Partial<SelectWords>) { this._words = v; this.draw(); }
  private get text(): SelectWords {
    const own = this._words;
    // A page that words "nothing matches" itself keeps its wording with the regex switch on too.
    return { ...(yue() ? YUE : EN), ...(own.nothing ? { nothingRegex: own.nothing } : {}), ...own };
  }
  private root: ShadowRoot;
  private pop?: HTMLDivElement;
  private query = '';
  private regex = false;
  private active = 0;
  private shown: SelectOption[] = [];
  private uidKey = `mrs${++uid}`;
  private outside = (e: Event) => { if (!e.composedPath().includes(this) && !(this.pop && e.composedPath().includes(this.pop))) this.close(false); };
  private reflow = () => this.place();

  constructor() {
    super();
    this.root = this.attachShadow({ mode: 'open', delegatesFocus: true });
  }
  get options() { return this._options; }
  set options(v: SelectOption[] | [string, string][]) {
    this._options = (v ?? []).map((o) => (Array.isArray(o) ? { value: String(o[0]), label: String(o[1]) } : { ...o, value: String(o.value) }));
    this.draw();
  }
  get value() { return this._value; }
  set value(v: string) { this._value = String(v ?? ''); this.draw(); }
  get label() { return this.getAttribute('label') ?? ''; }
  /** The accessible name: the visible label, or `name` where the row already shows one. */
  private get naming() { return this.label || this.getAttribute('name') || ''; }
  attributeChangedCallback(name: string, _o: string | null, n: string | null) { if (name === 'value') this._value = n ?? ''; this.draw(); }
  connectedCallback() { this.draw(); }
  disconnectedCallback() { this.close(false); }

  private selected() { return this._options.find((o) => o.value === this._value); }

  private draw() {
    const sel = this.selected();
    const ph = this.getAttribute('placeholder') ?? this.text.choose;
    // Drawing replaces the button, so put the focus back if it was there.
    const held = !!this.root.activeElement;
    this.root.innerHTML = `<style>${CSS}</style><div class="field${this.label ? '' : ' bare'}">${this.label && this.hasAttribute('plain') ? `<span class="lab" id="${this.uidKey}-l">${esc(this.label)}</span>` : ''}
      <button class="trigger" type="button" part="trigger" aria-haspopup="listbox" aria-expanded="${this.hasAttribute('open')}" ${this.label ? `aria-labelledby="${this.uidKey}-l ${this.uidKey}-v"` : `aria-label="${esc(this.naming ? `${this.naming}: ${sel?.label ?? ph}` : sel?.label ?? ph)}"`} ${this.hasAttribute('disabled') ? 'disabled' : ''}>
        <span class="val ${sel ? '' : 'placeholder'}" id="${this.uidKey}-v">${esc(sel?.label ?? ph)}</span>
        <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5z"/></svg></button>${this.hasAttribute('plain') ? '' : `${this.label ? `<span class="lab" id="${this.uidKey}-l">${esc(this.label)}</span>` : ''}<fieldset aria-hidden="true"><legend><span>${esc(this.label)}</span></legend></fieldset>`}</div>`;
    const b = this.root.querySelector('button')!;
    if (held) b.focus();
    b.addEventListener('click', () => (this.hasAttribute('open') ? this.close(true) : this.open()));
    b.addEventListener('keydown', (e) => { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); this.open(); } });
  }

  open() {
    if (this.hasAttribute('disabled') || this.pop) return;
    this.setAttribute('open', '');
    this.root.querySelector('button')?.setAttribute('aria-expanded', 'true');
    this.query = '';
    const pop = document.createElement('div');
    pop.attachShadow({ mode: 'open' });
    const plain = document.documentElement.dataset.look === 'plain' || this.hasAttribute('plain');
    pop.shadowRoot!.innerHTML = `<style>${CSS}</style><div class="pop" part="popup">
      <div class="bar"><input type="search" aria-label="${esc(`${this.text.search} ${this.naming}`.trim())}" placeholder="${esc(this.text.search)}" aria-controls="${this.uidKey}-list" autocomplete="off" spellcheck="false">
        <button class="rx" type="button" aria-pressed="${this.regex}" title="${words('Regex', '規則表達式')} (Alt+R)" aria-label="${esc(this.text.regex)}">.*</button></div>
      <div class="msg" aria-live="polite"></div>
      <ul role="listbox" id="${this.uidKey}-list" aria-label="${esc(this.naming || words('Options', '選項'))}" tabindex="-1"></ul></div>`;
    if (plain) pop.shadowRoot!.querySelector('.pop')!.setAttribute('style', 'border-radius:2px;box-shadow:none;animation:none');
    document.body.append(pop);
    // In the top layer the list is placed against the window, also when the page or an ancestor is a
    // size container, which would otherwise become the box that `position: fixed` counts from.
    if (typeof pop.showPopover === 'function') {
      pop.popover = 'manual';
      pop.style.cssText = 'position:fixed;inset:0 auto auto 0;width:0;height:0;margin:0;padding:0;border:0;background:none;overflow:visible';
      pop.showPopover();
    }
    this.pop = pop;
    const input = pop.shadowRoot!.querySelector('input')!;
    const rx = pop.shadowRoot!.querySelector('.rx') as HTMLButtonElement;
    input.addEventListener('input', () => { this.query = input.value; this.active = 0; this.list(); });
    input.addEventListener('keydown', (e) => this.onKey(e));
    rx.addEventListener('click', () => { this.regex = !this.regex; rx.setAttribute('aria-pressed', String(this.regex)); this.list(); input.focus(); });
    const idx = this._options.findIndex((o) => o.value === this._value);
    this.active = Math.max(0, idx);
    this.list();
    this.place();
    document.addEventListener('pointerdown', this.outside, true);
    window.addEventListener('resize', this.reflow);
    window.addEventListener('scroll', this.reflow, true);
    input.focus();
  }

  close(refocus: boolean) {
    if (!this.pop) return;
    this.pop.remove();
    this.pop = undefined;
    this.removeAttribute('open');
    this.root.querySelector('button')?.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', this.outside, true);
    window.removeEventListener('resize', this.reflow);
    window.removeEventListener('scroll', this.reflow, true);
    if (refocus) this.root.querySelector('button')?.focus();
  }

  private place() {
    if (!this.pop) return;
    const box = this.pop.shadowRoot!.querySelector('.pop') as HTMLElement;
    const r = this.root.querySelector('button')!.getBoundingClientRect();
    const below = innerHeight - r.bottom - 12, above = r.top - 12;
    const up = below < 220 && above > below;
    const room = Math.max(160, (up ? above : below) - 110);
    box.style.setProperty('--mr-list-max', `${Math.min(320, room)}px`);
    box.style.width = `${Math.max(r.width, 240)}px`;
    box.style.left = `${Math.min(Math.max(8, r.left), innerWidth - Math.max(r.width, 240) - 8)}px`;
    box.classList.toggle('up', up);
    if (up) { box.style.top = ''; box.style.bottom = `${innerHeight - r.top + 6}px`; } else { box.style.bottom = ''; box.style.top = `${r.bottom + 6}px`; }
  }

  private list() {
    if (!this.pop) return;
    const sr = this.pop.shadowRoot!;
    const { list, error, re } = filterOptions(this._options, this.query, this.regex);
    this.shown = list;
    if (this.active >= list.length) this.active = Math.max(0, list.length - 1);
    const msg = sr.querySelector('.msg')!;
    msg.className = `msg${error ? ' bad' : ''}`;
    const t = this.text;
    msg.textContent = error ? `${t.bad}: ${error}` : this.query ? t.match(list.length, this._options.length) : t.choices(this._options.length);
    const ul = sr.querySelector('ul')!;
    ul.innerHTML = list.length ? list.map((o, i) => `<li role="option" id="${this.uidKey}-o${i}" data-i="${i}" aria-selected="${o.value === this._value}" ${o.disabled ? 'aria-disabled="true"' : ''} class="${i === this.active ? 'active' : ''}">
      <span>${marked(o.label, error ? undefined : re)}</span>${o.hint ? `<span class="hint">${marked(o.hint, error ? undefined : re)}</span>` : ''}</li>`).join('')
      : `<li class="empty" role="presentation">${esc(this.regex ? t.nothingRegex : t.nothing)}</li>`;
    sr.querySelector('input')!.setAttribute('aria-activedescendant', list.length ? `${this.uidKey}-o${this.active}` : '');
    ul.querySelectorAll<HTMLElement>('[role="option"]').forEach((li) => {
      li.addEventListener('pointerenter', () => { this.active = Number(li.dataset.i); this.mark(); });
      li.addEventListener('click', () => this.pick(Number(li.dataset.i)));
    });
    this.mark();
  }

  private mark() {
    const sr = this.pop?.shadowRoot;
    if (!sr) return;
    sr.querySelectorAll('[role="option"]').forEach((li, i) => li.classList.toggle('active', i === this.active));
    sr.querySelector('input')?.setAttribute('aria-activedescendant', this.shown.length ? `${this.uidKey}-o${this.active}` : '');
    (sr.querySelector(`#${this.uidKey}-o${this.active}`) as HTMLElement | null)?.scrollIntoView?.({ block: 'nearest' });
  }

  private onKey(e: KeyboardEvent) {
    const n = this.shown.length;
    const move = (to: number) => { e.preventDefault(); this.active = Math.max(0, Math.min(n - 1, to)); this.mark(); };
    if (e.key === 'ArrowDown') move(this.active + 1);
    else if (e.key === 'ArrowUp') move(this.active - 1);
    else if (e.key === 'PageDown') move(this.active + 8);
    else if (e.key === 'PageUp') move(this.active - 8);
    else if (e.key === 'Home' && e.ctrlKey) move(0);
    else if (e.key === 'End' && e.ctrlKey) move(n - 1);
    else if (e.key === 'Enter') { e.preventDefault(); if (n) this.pick(this.active); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(true); }
    else if (e.key === 'Tab') this.close(false);
    else if ((e.key === 'r' || e.key === 'R') && e.altKey) { e.preventDefault(); (this.pop?.shadowRoot?.querySelector('.rx') as HTMLButtonElement)?.click(); }
  }

  private pick(i: number) {
    const o = this.shown[i];
    if (!o || o.disabled) return;
    const changed = o.value !== this._value;
    this._value = o.value;
    this.close(true);
    this.draw();
    this.root.querySelector('button')?.focus();
    if (changed) {
      this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    }
  }
}

if (!customElements.get('mr-select')) customElements.define('mr-select', MrSelect);
