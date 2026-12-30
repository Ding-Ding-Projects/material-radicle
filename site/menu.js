// The site's own right-click menu, in the Material look (flat in the plain look). It offers what
// fits where you clicked: the selection, a link, an image, then going back and forward, search,
// settings, the plain look and printing. Keyboard: arrows, Home, End, Enter and Escape.
(() => {
  const zh = () => document.documentElement.lang.startsWith('zh');
  const t = (en, yue) => (zh() ? yue : en);
  const ICONS = {"content_copy": "M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z", "link": "M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z", "open_in_new": "M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z", "arrow_back": "M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z", "arrow_forward": "M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z", "refresh": "M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z", "search": "M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z", "print": "M19 8H5c-1.66 0-3 1.34-3 3v6h4v4h12v-4h4v-6c0-1.66-1.34-3-3-3zm-3 11H8v-5h8v5zm3-7c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-1-9H6v4h12V3z", "contrast": "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18V4a8 8 0 0 1 0 16z", "settings": "M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z", "share": "M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z", "image": "M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z", "open_in_browser": "M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z"};
  let menu = null;
  let back = null;
  const close = () => { menu?.remove(); menu = null; back?.focus?.(); };
  const copy = (text) => navigator.clipboard?.writeText(text).catch(() => {});
  const base = document.querySelector('link[rel="icon"]')?.getAttribute('href')?.replace(/assets\/icon\.svg$/, '') ?? '';

  function items(target) {
    const out = [];
    const sel = String(getSelection() ?? '').trim();
    const link = target.closest('a[href]');
    const img = target.closest('img');
    if (sel) out.push({ shared: true, label: t('Copy', '複製'), key: 'Ctrl+C', icon: 'content_copy', run: () => copy(sel) });
    if (link) {
      out.push({ shared: true, label: t('Open link', '打開連結'), icon: 'open_in_browser', run: () => link.click() });
      out.push({ label: t('Open in a new tab', '喺新分頁打開'), icon: 'open_in_new', run: () => open(link.href, '_blank', 'noopener') });
      out.push({ label: t('Copy link', '複製連結'), icon: 'link', run: () => copy(link.href) });
    }
    if (img) out.push({ label: t('Open picture in a new tab', '喺新分頁打開圖片'), icon: 'image', run: () => open(img.currentSrc || img.src, '_blank', 'noopener') });
    if (out.length) out.push('-');
    out.push({ label: t('Back', '返回'), key: 'Alt+←', icon: 'arrow_back', run: () => history.back(), off: history.length < 2 });
    out.push({ label: t('Forward', '前進'), key: 'Alt+→', icon: 'arrow_forward', run: () => history.forward() });
    out.push({ shared: true, label: t('Reload', '重新載入'), key: 'F5', icon: 'refresh', run: () => location.reload() });
    out.push('-');
    out.push({ shared: true, label: t('Search the site', '搜尋網站'), key: 'Ctrl+Shift+F', icon: 'search', run: () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F', code: 'KeyF', ctrlKey: true, shiftKey: true, bubbles: true })) });
    out.push({ label: t('Copy page address', '複製頁面網址'), icon: 'share', run: () => copy(location.href) });
    const plain = document.documentElement.hasAttribute('data-plain');
    out.push({ label: plain ? t('Modern look', '現代外觀') : t('Plain look', '樸素外觀'), icon: 'contrast', run: () => { const box = document.querySelector('[data-set="plain"]'); if (box) { box.checked = !plain; box.dispatchEvent(new Event('change')); } } });
    out.push({ label: t('Site settings', '網站設定'), icon: 'settings', run: () => { location.href = `${base}settings.html`; } });
    out.push({ label: t('Print', '列印'), key: 'Ctrl+P', icon: 'print', run: () => print() });
    return out;
  }

  window.siteMenu = (target) => items(target).filter((i) => i !== '-' && !i.off && !i.shared).map((i) => ({ label: i.label, shortcut: i.key, run: i.run }));

  function show(x, y, list) {
    close();
    menu = document.createElement('div');
    menu.className = 'site-menu';
    menu.setAttribute('role', 'menu');
    for (const it of list) {
      if (it === '-') { const hr = document.createElement('div'); hr.className = 'site-menu-sep'; hr.setAttribute('role', 'separator'); menu.append(hr); continue; }
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'menuitem'); b.disabled = Boolean(it.off);
      b.innerHTML = `<svg class="msi" viewBox="0 0 24 24" aria-hidden="true"><path></path></svg><span class="lbl"></span>${it.key ? '<kbd></kbd>' : ''}`;
      b.querySelector('path').setAttribute('d', ICONS[it.icon] ?? '');
      b.querySelector('.lbl').textContent = it.label;
      if (it.key) b.querySelector('kbd').textContent = it.key;
      b.addEventListener('click', () => { close(); it.run(); });
      menu.append(b);
    }
    document.body.append(menu);
    // offsetWidth and offsetHeight ignore the opening animation's scale.
    const w = menu.offsetWidth; const h = menu.offsetHeight;
    menu.style.left = `${Math.max(8, Math.min(x, innerWidth - w - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, innerHeight - h - 8))}px`;
    menu.style.maxHeight = `${innerHeight - 16}px`;
    menu.style.overflowY = 'auto';
    menu.querySelector('button:not(:disabled)')?.focus();
  }

  addEventListener('contextmenu', (e) => {
    const target = e.target;
    if (document.documentElement.hasAttribute('data-personal')) return; // the shared menu shows these entries too
    if (!(target instanceof Element) || target.closest('input, textarea, [contenteditable="true"], iframe, .no-site-menu')) return;
    e.preventDefault();
    back = document.activeElement;
    const box = target.getBoundingClientRect();
    show(e.clientX || box.left, e.clientY || box.bottom, items(target));
  });
  addEventListener('pointerdown', (e) => { if (menu && !menu.contains(e.target)) close(); }, true);
  addEventListener('scroll', () => { if (menu) close(); }, { passive: true });
  addEventListener('blur', () => { if (menu) close(); });
  addEventListener('keydown', (e) => {
    if (!menu) return;
    const all = [...menu.querySelectorAll('button:not(:disabled)')];
    const i = all.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); all[(i + 1) % all.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); all[(i - 1 + all.length) % all.length]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); all[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); all.at(-1)?.focus(); }
    else if (e.key === 'Tab') { e.preventDefault(); close(); }
  });
})();
