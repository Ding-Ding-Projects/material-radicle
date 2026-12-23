// The same Material 3 colour roles and seed colour as the Material Radicle web app.
import { argbFromHex, hexFromArgb, themeFromSourceColor } from '@material/material-color-utilities';

const SEED = '#5b5bd6';
const kebab = (s) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

export function applyTheme(settings) {
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const reduced = settings.motion === 'reduced' || (settings.motion === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const theme = themeFromSourceColor(argbFromHex(SEED));
  const scheme = (dark ? theme.schemes.dark : theme.schemes.light).toJSON();
  const tones = dark
    ? { surfaceContainerLowest: 4, surfaceContainerLow: 10, surfaceContainer: 12, surfaceContainerHigh: 17, surfaceContainerHighest: 22 }
    : { surfaceContainerLowest: 100, surfaceContainerLow: 96, surfaceContainer: 94, surfaceContainerHigh: 92, surfaceContainerHighest: 90 };
  const root = document.documentElement;
  for (const [role, value] of Object.entries(scheme)) root.style.setProperty(`--md-sys-color-${kebab(role)}`, hexFromArgb(value));
  for (const [role, tone] of Object.entries(tones)) root.style.setProperty(`--md-sys-color-${kebab(role)}`, hexFromArgb(theme.palettes.neutral.tone(tone)));
  root.style.colorScheme = dark ? 'dark' : 'light';
  root.dataset.motion = reduced ? 'reduced' : 'full';
  root.lang = settings.language === 'both' ? 'en' : settings.language;
  root.dataset.look = settings.look === 'plain' ? 'plain' : 'modern';
}
