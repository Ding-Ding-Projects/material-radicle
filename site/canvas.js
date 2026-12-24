// The design canvas page. Live view: the real boards run in frames, scaled to fit, loaded as they
// come near the screen. Pictures view: the rendered pictures, the top of each or the whole board.
(function () {
  const $$ = (q, r = document) => [...r.querySelectorAll(q)];
  const press = (group, on) => { for (const o of group) o.setAttribute('aria-pressed', String(o === on)); };

  const whole = $$('[data-whole]');
  for (const b of whole) b.addEventListener('click', () => {
    press(whole, b);
    for (const wall of $$('.boards')) wall.classList.toggle('whole', b.dataset.whole === 'true');
  });

  const views = $$('[data-view]');
  for (const b of views) b.addEventListener('click', () => {
    press(views, b);
    const pics = b.dataset.view === 'pictures';
    for (const el of $$('.view-pictures, .pics-only')) el.hidden = !pics;
    for (const el of $$('.view-live')) el.hidden = pics;
    if (!pics) fit();
  });

  // Each board is drawn at its own size and scaled to the width it has, so nothing is cut off.
  const frames = $$('.liveboard .frame');
  function fit() {
    for (const f of frames) {
      if (!f.offsetParent) continue;
      const cs = getComputedStyle(f);
      const w = +cs.getPropertyValue('--w'), h = +cs.getPropertyValue('--h');
      const k = Math.min(1, f.clientWidth / w);
      f.style.height = `${Math.ceil(h * k)}px`;
      f.querySelector('iframe').style.transform = `scale(${k})`;
    }
  }
  addEventListener('resize', fit);
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(document.body);

  const load = (f) => { const i = f.querySelector('iframe'); if (!i.src && i.dataset.src) i.src = i.dataset.src; };
  if ('IntersectionObserver' in window) {
    const seen = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { load(e.target); seen.unobserve(e.target); } }, { rootMargin: '600px 0px' });
    for (const f of frames) seen.observe(f);
  } else frames.forEach(load);

  // A board takes clicks only after "Click to use the board", so scrolling past it on a phone
  // never gets caught inside it. Escape or a click outside gives the page back.
  for (const f of frames) {
    f.querySelector('.use').addEventListener('click', () => {
      load(f); f.classList.add('using');
      const i = f.querySelector('iframe'); i.tabIndex = 0; i.focus();
    });
  }
  const release = () => { for (const f of $$('.frame.using')) { f.classList.remove('using'); f.querySelector('iframe').tabIndex = -1; } };
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.frame.using')) release(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') release(); });

  // Pages of a set: one page shows at a time, like the canvas.
  for (const b of $$('[data-page]')) b.addEventListener('click', () => {
    const set = b.closest('.livepages');
    press($$('[data-page]', set), b);
    for (const body of $$('[data-page-body]', set.parentElement)) body.hidden = body.dataset.pageBody !== b.dataset.page;
    fit();
  });
  // A link to #page-<set>-<page> opens that page.
  const hash = decodeURIComponent(location.hash.slice(1));
  if (hash.startsWith('page-')) { const b = document.querySelector(`[data-page="${CSS.escape(hash.slice(5))}"]`); if (b) b.click(); }
  fit();
})();
