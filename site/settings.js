// The settings page. Every change goes through window.site (site.js), which saves it in this browser.
(function () {
  const said = document.querySelector('[data-said]');
  const say = (en, yue) => { said.textContent = window.site.get().lang === 'yue' ? yue : window.site.get().lang === 'both' ? `${en} ${yue}` : en; };
  const CHOICES = { lang: ['en', 'yue', 'both'], theme: ['auto', 'light', 'dark'], size: [100, 115, 130], accent: ['#0b57d0', '#0b6e63', '#4b45c6', '#b0460a', '#1f5fae'], plain: [true, false], motion: [true, false] };

  function draw() {
    const state = window.site.get();
    for (const b of document.querySelectorAll('[data-pick]')) b.setAttribute('aria-pressed', String(String(state[b.dataset.pick]) === b.dataset.value));
    for (const b of document.querySelectorAll('[data-switch]')) b.setAttribute('aria-checked', String(!!state[b.dataset.switch]));
  }
  for (const b of document.querySelectorAll('[data-pick]')) b.addEventListener('click', () => window.site.set({ [b.dataset.pick]: b.dataset.pick === 'size' ? Number(b.dataset.value) : b.dataset.value }));
  for (const b of document.querySelectorAll('[data-switch]')) b.addEventListener('click', () => window.site.set({ [b.dataset.switch]: !window.site.get()[b.dataset.switch] }));

  document.querySelector('[data-export]').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ format: 'material-radicle-site', version: 1, settings: window.site.get() }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'material-radicle-site-settings.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    say('Settings file saved.', '設定檔已經儲存。');
  });
  const input = document.querySelector('[data-import]');
  document.querySelector('[data-import-label]').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    try {
      if (file.size > 4096) throw new Error('too large');
      const data = JSON.parse(await file.text());
      if (data?.format !== 'material-radicle-site' || data.version !== 1) throw new Error('wrong kind');
      const changes = {};
      for (const [key, allowed] of Object.entries(CHOICES)) {
        if (!(key in data.settings)) continue;
        if (!allowed.includes(data.settings[key]) && !(key === 'accent' && /^#[0-9a-f]{6}$/i.test(data.settings[key])) && !(key === 'size' && data.settings[key] >= 80 && data.settings[key] <= 160)) throw new Error('bad value');
        changes[key] = data.settings[key];
      }
      window.site.set(changes);
      say('Settings imported.', '設定已經匯入。');
    } catch { say('That is not a settings file from this site, so nothing changed.', '呢個唔係本網站嘅設定檔，所以乜都冇改。'); }
  });
  document.querySelector('[data-wipe]').addEventListener('click', () => { window.site.reset(); say('Everything is back to the start.', '全部還原咗。'); });
  document.addEventListener('site:applied', draw);
  draw();
})();
