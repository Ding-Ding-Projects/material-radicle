// Every page: the saved choices, the menu, copy buttons, the home page steps and motion, and the
// dim sum surprise. Choices are kept in this browser only.
(function () {
  const root = document.documentElement;
  const KEY = 'material-radicle-site';
  const DEFAULTS = { lang: 'en', theme: 'auto', accent: '#0b57d0', size: 100, plain: false, motion: true, look: 3 };
  const quiet = matchMedia('(prefers-reduced-motion: reduce)');
  const night = matchMedia('(prefers-color-scheme: dark)');

  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
      // Teal was the shipped colour before look 3. A visitor who never picked a colour gets the new one.
      if (saved.look !== 3 && saved.accent === '#0b6e63') delete saved.accent;
      return { ...DEFAULTS, ...saved, look: 3 };
    } catch { return { ...DEFAULTS }; }
  }
  let state = read();

  function apply() {
    root.dataset.lang = ['en', 'yue', 'both'].includes(state.lang) ? state.lang : 'en';
    root.lang = root.dataset.lang === 'yue' ? 'yue-Hant-HK' : 'en';
    root.dataset.theme = state.theme === 'dark' || (state.theme !== 'light' && night.matches) ? 'dark' : 'light';
    root.toggleAttribute('data-plain', !!state.plain);
    root.toggleAttribute('data-still', state.motion === false);
    if (/^#[0-9a-f]{6}$/i.test(state.accent)) root.style.setProperty('--accent-choice', state.accent);
    if (state.size !== 100 && state.size >= 80 && state.size <= 160) root.style.setProperty('--scale', state.size / 100); else root.style.removeProperty('--scale');
    for (const el of document.querySelectorAll('[data-set="lang"]')) {
      el.options = [{ value: 'en', label: 'English' }, { value: 'yue', label: '廣東話' }, { value: 'both', label: '雙語 Both' }];
      el.value = root.dataset.lang;
      el.toggleAttribute('plain', !!state.plain);
    }
    for (const el of document.querySelectorAll('[data-set="plain"]')) el.checked = !!state.plain;
    // Attributes cannot hold two languages at once, so the Cantonese is swapped in.
    for (const name of ['aria-label', 'placeholder', 'alt']) {
      for (const el of document.querySelectorAll(`[data-yue-${name}]`)) {
        if (!el.hasAttribute(`data-en-${name}`)) el.setAttribute(`data-en-${name}`, el.getAttribute(name) ?? '');
        el.setAttribute(name, el.getAttribute(`data-${root.dataset.lang === 'yue' ? 'yue' : 'en'}-${name}`));
      }
    }
    document.dispatchEvent(new CustomEvent('site:applied'));
  }
  function set(changes) {
    state = { ...state, ...changes };
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private windows may refuse */ }
    apply();
  }
  window.site = { get: () => ({ ...state }), set, reset() { try { localStorage.removeItem(KEY); } catch { /* nothing saved */ } state = { ...DEFAULTS }; root.style.removeProperty('--accent-choice'); apply(); }, defaults: DEFAULTS };

  for (const el of document.querySelectorAll('[data-set="lang"]')) el.addEventListener('change', () => set({ lang: el.value }));
  for (const el of document.querySelectorAll('[data-set="plain"]')) el.addEventListener('change', () => set({ plain: el.checked }));
  night.addEventListener('change', apply);
  addEventListener('storage', (e) => { if (e.key === KEY) { state = read(); apply(); } });

  // The personal features are large, so they load once the page has settled, or at once when wanted.
  let personal = null;
  const base = document.body.dataset.root || '';
  const style = () => { if (document.getElementById('personal-css')) return; const l = document.createElement('link'); l.id = 'personal-css'; l.rel = 'stylesheet'; l.href = `${base}assets/personal/personal.css`; document.head.append(l); };
  const wanted = (what, e) => (personal ??= style() ?? import(new URL(`${base}assets/personal/personal.js`, location.href).href)).then((m) => (what ? m.open[what](e) : m)).catch(() => { personal = null; });
  window.sitePersonal = wanted;
  document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-open]'); if (b) { e.preventDefault(); wanted(b.dataset.open, e); } });
  addEventListener('keydown', (e) => {
    if (root.hasAttribute('data-personal') || !e.ctrlKey || !e.shiftKey || e.code !== 'KeyF') return;
    e.preventDefault(); wanted('search', e);
  });
  addEventListener('load', () => {
    if (/^#\/./.test(location.hash)) wanted();
    else if (!navigator.connection?.saveData) (window.requestIdleCallback ?? ((f) => setTimeout(f, 1500)))(() => wanted(), { timeout: 6000 });
  });

  // Menu
  const menu = document.querySelector('.menu'), sheet = document.getElementById('sheet');
  function openMenu(open) { menu.setAttribute('aria-expanded', String(open)); sheet.hidden = !open; }
  menu?.addEventListener('click', () => openMenu(sheet.hidden));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet && !sheet.hidden) { openMenu(false); menu.focus(); } });
  sheet?.addEventListener('click', (e) => { if (e.target.closest('a')) openMenu(false); });

  // Copy buttons: data-copy names the element whose text is copied.
  document.addEventListener('click', async (e) => {
    const button = e.target.closest('[data-copy]');
    if (!button) return;
    const source = document.getElementById(button.dataset.copy);
    const label = button.querySelector('[aria-live]') || button;
    const text = source.dataset.copyText || source.textContent;
    const before = label.innerHTML;
    try { await navigator.clipboard.writeText(text); label.textContent = 'Copied 已複製'; }
    catch { getSelection().selectAllChildren(source); label.textContent = 'Press Ctrl+C 撳 Ctrl+C'; }
    clearTimeout(button.timer);
    button.timer = setTimeout(() => { label.innerHTML = before; delete button.dataset.busy; }, 2000);
  });

  // Home: the three steps of a patch
  const stories = [...document.querySelectorAll('[data-story]')];
  for (const b of stories) {
    b.addEventListener('click', () => {
      for (const o of stories) o.setAttribute('aria-pressed', String(o === b));
      for (const f of document.querySelectorAll('[data-fig]')) f.classList.toggle('on', f.dataset.fig === b.dataset.story);
    });
  }

  // Home: the travelling patch and its pause button
  const stage = document.getElementById('stage'), motion = document.getElementById('motion');
  if (stage && motion) {
    let paused = false;
    const draw = () => {
      const allowed = !quiet.matches && state.motion !== false;
      stage.classList.toggle('live', allowed && !paused);
      motion.hidden = !allowed;
      motion.setAttribute('aria-pressed', String(paused));
    };
    motion.addEventListener('click', () => { paused = !paused; draw(); });
    quiet.addEventListener('change', draw);
    document.addEventListener('site:applied', draw);
  }

  apply();

  // The dim sum surprise: one visit in ten, one dish, for a few seconds.
  if (Math.random() < 0.1) {
    const dishes = [['Har gow', '蝦餃'], ['Siu mai', '燒賣'], ['Char siu bao', '叉燒包'], ['Egg tart', '蛋撻'], ['Cheung fun', '腸粉']];
    const d = dishes[Math.floor(Math.random() * dishes.length)];
    const card = document.createElement('aside');
    card.className = 'dim-sum';
    card.setAttribute('role', 'status');
    card.textContent = `${d[0]} ${d[1]}`;
    document.documentElement.append(card);
    setTimeout(() => card.remove(), 6000);
  }
})();

// Point the Windows download buttons at the exact installer of the newest Windows release, with its
// version. The Linux releases have no installer exe, so they are skipped. The address written when
// the site was built stays when GitHub does not answer.
(async () => {
  const buttons = [...document.querySelectorAll('#dl-main, .dl-setup')];
  const versions = [...document.querySelectorAll('#dl-version, .dl-version')];
  if (!buttons.length) return;
  try {
    const r = await fetch('https://api.github.com/repos/Ding-Ding-Projects/material-radicle/releases?per_page=30', { headers: { accept: 'application/vnd.github+json' } });
    if (!r.ok) return;
    const release = (await r.json()).filter((x) => /^desktop-v/.test(x.tag_name) && !x.draft && !x.prerelease).sort((a, b) => String(b.published_at).localeCompare(String(a.published_at)))[0];
    const asset = release?.assets?.find((a) => /^Material-Radicle-[\d.]+-Setup\.exe$/.test(a.name));
    if (!asset) return;
    for (const b of buttons) b.href = asset.browser_download_url;
    const text = `${asset.name.match(/Material-Radicle-([\d.]+)-Setup/)[1]} · ${String(release.published_at).slice(0, 10)}`;
    for (const v of versions) v.textContent = text;
  } catch { /* keep the links written at build time */ }
})();
