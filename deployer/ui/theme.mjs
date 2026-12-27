// Colours live in styles.css (plain look) and glass.css (the modern one) as --md-sys-color-* tokens, the same values the design boards use.
// This only says which set applies, and returns the colours for the window's own title bar buttons.

export function applyTheme(settings) {
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const reduced = settings.motion === 'reduced' || (settings.motion === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.dark = String(dark); // what the shared glass tokens go by
  root.dataset.motion = reduced ? 'reduced' : 'full';
  root.dataset.look = settings.look === 'plain' ? 'plain' : 'modern';
  root.lang = settings.language === 'both' ? 'en' : settings.language;
  if (settings.look === 'plain') return dark ? { color: '#1c1c1c', symbolColor: '#eeeeee' } : { color: '#eeeeee', symbolColor: '#111111' };
  return { color: '#00000000', symbolColor: dark ? '#e3ebe8' : '#14201d' };
}
