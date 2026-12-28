// Colours are the --md-sys-color-* tokens of ui/src/styles/material-tokens.css, the same values the design boards use; the plain look has its own in styles.css.
// This only says which set applies, and returns the colours for the window's own title bar buttons.

export function applyTheme(settings) {
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const reduced = settings.motion === 'reduced' || (settings.motion === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.dark = String(dark); // what the shared tokens go by
  root.dataset.motion = reduced ? 'reduced' : 'full';
  root.dataset.look = settings.look === 'plain' ? 'plain' : 'modern';
  root.lang = settings.language === 'both' ? 'en' : settings.language;
  if (settings.look === 'plain') return dark ? { color: '#1c1c1c', symbolColor: '#eeeeee' } : { color: '#eeeeee', symbolColor: '#111111' };
  return { color: '#00000000', symbolColor: dark ? '#e3e3e3' : '#1f1f1f' };
}
