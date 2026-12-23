// Puts the theme and motion choice on the page. The colours are the tokens in styles.css, which are
// the ones the design boards use (design/deploy/tools/lib.mjs).
export function applyTheme(settings) {
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const reduced = settings.motion === 'reduced' || (settings.motion === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.motion = reduced ? 'reduced' : 'full';
  root.lang = settings.language;
  return dark ? { color: '#1f1f25', symbolColor: '#e5e1e9' } : { color: '#f0ecf6', symbolColor: '#1b1b21' };
}
