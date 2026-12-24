// Colours live in styles.css as --md-sys-color-* tokens, the same values the design boards use.
// This only says which set applies, and returns the colours for the window's own title bar buttons.

export function applyTheme(settings) {
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const reduced = settings.motion === 'reduced' || (settings.motion === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.motion = reduced ? 'reduced' : 'full';
  root.dataset.look = settings.look === 'plain' ? 'plain' : 'modern';
  root.lang = settings.language === 'both' ? 'en' : settings.language;
  return dark ? { color: '#1f1f25', symbolColor: '#e5e1e9' } : { color: '#f0ecf6', symbolColor: '#1b1b21' };
}
