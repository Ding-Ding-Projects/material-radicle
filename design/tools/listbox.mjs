// The boards' own dropdown: a glass list with a search bar and a regular expression switch.
// Boards are written with plain <select> tags. listboxes() turns each into this before the file is saved.
const attr = (s, n) => s.match(new RegExp(`\\s${n}="([^"]*)"`))?.[1];
const ROOM = /^(width|max-width|min-width|flex|margin|margin-left|align-self|justify-self|grid-column)$/;
let count = 0;

/** Swaps every select in a board's markup. A value and onChange bound to the board keep working. */
export function listboxes(html) {
  return html.replace(/<select([^>]*)>([\s\S]*?)<\/select>/g, (_, a, inner) => {
    const id = attr(a, 'id') ?? `lb${++count}`, bound = attr(a, 'value'), pick = attr(a, 'onChange'), aria = attr(a, 'aria-label');
    const style = (attr(a, 'style') ?? '').split(';').filter(Boolean), room = style.filter((d) => ROOM.test(d.split(':')[0].trim())), rest = style.filter((d) => !room.includes(d));
    let first, chosen;
    const list = inner.replace(/<option([^>]*)>([\s\S]*?)<\/option>/g, (_m, o, text) => {
      const v = attr(o, 'value') ?? text; first ??= text; if (/\sselected/.test(o)) chosen = [text, v];
      return `<button type="button" role="option" aria-selected="false" tabindex="-1" value="${v}"${pick ? ` onClick="${pick}"` : ''}>${text}</button>`;
    });
    const now = bound ?? chosen?.[1];
    return `<div class="lb"${now != null ? ` data-${bound != null ? 'v' : 'start'}="${now}"` : ''} style="${room.join(';')}"><button type="button" id="${id}" class="lbb${attr(a, 'class') ? ` ${attr(a, 'class')}` : ''}"${aria ? ` aria-label="${aria}"` : ''} aria-haspopup="listbox" popovertarget="${id}-list"${attr(a, 'disabled') ? ` disabled="${attr(a, 'disabled')}"` : ''} style="${rest.join(';')}"><span class="lbv">${chosen?.[0] ?? first ?? ''}</span><span class="ms" aria-hidden="true" style="font-size:20px">expand_more</span></button><div class="lbp" id="${id}-list" popover="auto"><div class="lbs"><span class="ms" aria-hidden="true" style="font-size:18px">search</span><input type="search" class="lbq" aria-label="Search these choices" placeholder="Search" autocomplete="off" spellcheck="false"><button type="button" class="lbx" aria-pressed="false" aria-label="Use a regular expression">.*</button></div><div class="lbo" role="listbox" aria-label="${aria ?? 'Choices'}">${list}</div><p class="lbn" hidden="">Nothing matches.</p></div></div>`;
  });
}

export const LISTBOX_CSS = `.mr .lb{min-width:0;max-width:100%}.mr .lbb{width:100%;min-width:0;display:flex;align-items:center;gap:8px;text-align:left;cursor:pointer;box-shadow:inset 0 1px 0 rgb(255 255 255 / .45)}.mr .lbb:disabled{opacity:.5}.mr .lbv{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mr .lbb .ms{transition:rotate .18s}.mr .lb:has(:popover-open) .lbb .ms{rotate:180deg}
.mr .lbp{position:fixed;inset:auto;margin:0;padding:8px;border:0;border-radius:22px;width:max-content;max-width:min(420px,94vw);max-height:min(360px,80vh);overflow:hidden;color:inherit;background:var(--pane-solid);box-shadow:var(--edge),var(--cast-high)}.mr .lbp:popover-open{display:flex;flex-direction:column;gap:6px;animation:pop .18s cubic-bezier(.2,0,0,1)}
.mr .lbs{flex:none;display:flex;align-items:center;gap:8px;min-height:44px;padding:0 6px 0 12px;border-radius:16px;background:var(--well);box-shadow:inset 0 0 0 1px var(--hair)}.mr .lbs:focus-within{box-shadow:inset 0 0 0 2px var(--md-sys-color-primary)}.mr .lbq{flex:1;min-width:0;width:120px;min-height:40px;border:0;outline:0;padding:0;background:transparent;color:inherit;font:inherit;font-size:14px;box-shadow:none!important}
.mr .lbx{flex:none;min-width:36px;min-height:32px;border:0;border-radius:12px;background:transparent;color:var(--md-sys-color-on-surface-variant);font:600 13px 'Roboto Mono',monospace}.mr .lbx[aria-pressed="true"]{background:var(--mark);color:var(--md-sys-color-primary)}
.mr .lbo{min-height:0;overflow:auto;display:flex;flex-direction:column;gap:2px}.mr .lbo button{flex:none;min-height:44px;padding:8px 14px;border:0;border-radius:14px;background:transparent;color:inherit;font:inherit;font-size:14px;text-align:left}.mr .lbo button[hidden]{display:none}.mr .lbo button:hover,.mr .lbo button:focus-visible{background:var(--tint-2)}.mr .lbo button[aria-selected="true"]{background:var(--mark);font-weight:650}.mr .lbn{margin:0;padding:8px 14px 10px;font-size:13px}
@media (max-width:700px){.mr .lbb,.mr .lbx{min-height:44px!important}}`;

/** Methods for a board's component. lists() keeps each closed field in step and is safe to call often. */
export const LISTBOX_JS = `  lists() {
    const r = this.root; if (!r) return;
    const sift = (b) => {
      const q = b.querySelector('.lbq').value, x = b.querySelector('.lbx').getAttribute('aria-pressed') === 'true', note = b.querySelector('.lbn');
      let hit = (t) => t.toLowerCase().includes(q.toLowerCase()), bad = false, n = 0;
      if (x && q) { try { const re = new RegExp(q, 'i'); hit = (t) => re.test(t); } catch { bad = true; } }
      b.querySelectorAll('[role=option]').forEach((o) => { o.hidden = bad || !hit(o.textContent); n += !o.hidden; });
      note.hidden = n > 0; note.textContent = bad ? 'This pattern is not finished.' : 'Nothing matches.';
    };
    if (!r.__lists) {
      r.__lists = true;
      r.addEventListener('click', (e) => {
        const b = e.target.closest?.('.lbp')?.parentElement; if (!b) return;
        const x = e.target.closest('.lbx'), o = e.target.closest('[role=option]');
        if (x) { x.setAttribute('aria-pressed', String(x.getAttribute('aria-pressed') !== 'true')); sift(b); }
        if (o) { b.__pick = o.value; const p = b.querySelector('.lbp'); if (p.matches(':popover-open')) { p.hidePopover(); b.querySelector('.lbb').focus(); } this.lists(); }
      });
      r.addEventListener('input', (e) => { if (e.target.matches?.('.lbq')) sift(e.target.closest('.lb')); });
      r.addEventListener('toggle', (e) => {
        const p = e.target; if (!p.matches?.('.lbp') || e.newState !== 'open') return;
        const b = p.parentElement, f = b.querySelector('.lbb').getBoundingClientRect(); p.querySelector('.lbq').value = ''; sift(b);
        p.style.minWidth = Math.max(f.width, 220) + 'px'; const w = p.offsetWidth, h = p.offsetHeight, up = f.bottom + 6 + h > innerHeight && f.top - 6 - h > 0;
        p.style.left = Math.max(8, Math.min(f.left, innerWidth - w - 8)) + 'px'; p.style.top = (up ? f.top - 6 - h : f.bottom + 6) + 'px'; p.querySelector('.lbq').focus({ preventScroll: true });
      }, true);
      r.addEventListener('keydown', (e) => {
        const p = e.target.closest?.('.lbp'); if (!p) return;
        const all = [...p.querySelectorAll('[role=option]:not([hidden])')], i = all.indexOf(document.activeElement);
        const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: i < 0 ? null : 0, End: i < 0 ? null : all.length - 1 }[e.key];
        if (e.key === 'Enter' && i < 0 && all[0]) { e.preventDefault(); all[0].click(); }
        if (to == null) return; e.preventDefault(); to < 0 ? p.querySelector('.lbq').focus() : all[Math.min(to, all.length - 1)]?.focus();
      });
    }
    r.querySelectorAll('.lb').forEach((b) => {
      const all = [...b.querySelectorAll('[role=option]')], v = b.dataset.v ?? b.__pick ?? b.dataset.start, on = all.find((o) => o.value === v) ?? all[0];
      all.forEach((o) => o.setAttribute('aria-selected', String(o === on))); if (on) b.querySelector('.lbv').textContent = on.textContent;
    });
  }
`;
