// Turns the person's seed colour into a full Material 3 colour scheme, and applies the look,
// density, text size and motion choices. The plain look removes every custom style.
import { argbFromHex, hexFromArgb, themeFromSourceColor, Scheme } from '@material/material-color-utilities';
import { settings, Settings } from './settings';
import { motionVars } from './motion-model';

/** Google's own blue. Its two schemes are the ones Google's web apps use, not worked out from the seed.
 * They are the same as in styles/material-tokens.css; a test keeps them equal. */
export const GOOGLE_BLUE = '#0b57d0';
export const GOOGLE_LIGHT: Record<string, string> = { primary: '#0b57d0', onPrimary: '#ffffff', primaryContainer: '#d3e3fd', onPrimaryContainer: '#0842a0', secondary: '#00639b', onSecondary: '#ffffff', secondaryContainer: '#c2e7ff', onSecondaryContainer: '#004a77', tertiary: '#146c2e', onTertiary: '#ffffff', tertiaryContainer: '#c4eed0', onTertiaryContainer: '#0f5223', error: '#b3261e', onError: '#ffffff', errorContainer: '#f9dedc', onErrorContainer: '#8c1d18', background: '#ffffff', onBackground: '#1f1f1f', surface: '#ffffff', onSurface: '#1f1f1f', surfaceVariant: '#e1e3e1', onSurfaceVariant: '#444746', outline: '#747775', outlineVariant: '#c4c7c5', surfaceDim: '#d3dbe5', surfaceBright: '#ffffff', surfaceContainerLowest: '#ffffff', surfaceContainerLow: '#f8fafd', surfaceContainer: '#f0f4f9', surfaceContainerHigh: '#e9eef6', surfaceContainerHighest: '#dde3ea', inverseSurface: '#303030', inverseOnSurface: '#f2f2f2', inversePrimary: '#a8c7fa', shadow: '#000000', scrim: '#000000' };
export const GOOGLE_DARK: Record<string, string> = { primary: '#a8c7fa', onPrimary: '#062e6f', primaryContainer: '#0842a0', onPrimaryContainer: '#d3e3fd', secondary: '#7fcfff', onSecondary: '#003355', secondaryContainer: '#004a77', onSecondaryContainer: '#c2e7ff', tertiary: '#6dd58c', onTertiary: '#0a3818', tertiaryContainer: '#0f5223', onTertiaryContainer: '#c4eed0', error: '#f2b8b5', onError: '#601410', errorContainer: '#8c1d18', onErrorContainer: '#f9dedc', background: '#131314', onBackground: '#e3e3e3', surface: '#131314', onSurface: '#e3e3e3', surfaceVariant: '#444746', onSurfaceVariant: '#c4c7c5', outline: '#8e918f', outlineVariant: '#444746', surfaceDim: '#131314', surfaceBright: '#37393b', surfaceContainerLowest: '#0e0e0e', surfaceContainerLow: '#1b1b1b', surfaceContainer: '#1e1f20', surfaceContainerHigh: '#282a2c', surfaceContainerHighest: '#333537', inverseSurface: '#e3e3e3', inverseOnSurface: '#303030', inversePrimary: '#0b57d0' };

const ROLES: (keyof ReturnType<Scheme['toJSON']>)[] = [
  'primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer', 'secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer',
  'tertiary', 'onTertiary', 'tertiaryContainer', 'onTertiaryContainer', 'error', 'onError', 'errorContainer', 'onErrorContainer',
  'background', 'onBackground', 'surface', 'onSurface', 'surfaceVariant', 'onSurfaceVariant', 'outline', 'outlineVariant',
  'shadow', 'scrim', 'inverseSurface', 'inverseOnSurface', 'inversePrimary',
];

const CONTAINERS = ['surfaceDim', 'surfaceBright', 'surfaceContainerLowest', 'surfaceContainerLow', 'surfaceContainer', 'surfaceContainerHigh', 'surfaceContainerHighest'];

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());

export function prefersDark(s: Settings): boolean {
  if (s.theme === 'dark') return true;
  if (s.theme === 'light') return false;
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
}

export function reducedMotion(s: Settings): boolean {
  if (s.reducedMotion === 'on' || s.adhd.lowStimulation || !s.motion.on) return true;
  if (s.reducedMotion === 'off') return false;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Solid menus and dialogs instead of slightly see-through ones: for More contrast, and when the system asks for it. */
export function solidPanes(s: Settings): boolean {
  return s.contrast || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-transparency: reduce)').matches);
}

export function schemeFor(seed: string, dark: boolean): Record<string, string> {
  if (seed.toLowerCase() === GOOGLE_BLUE) return dark ? { ...GOOGLE_LIGHT, ...GOOGLE_DARK } : { ...GOOGLE_LIGHT };
  const theme = themeFromSourceColor(argbFromHex(seed));
  const scheme = (dark ? theme.schemes.dark : theme.schemes.light).toJSON() as Record<string, number>;
  const out: Record<string, string> = {};
  for (const r of ROLES) out[r as string] = hexFromArgb(scheme[r as string]);
  // Surface container tones from the neutral palette, as Material 3 defines them.
  const n = theme.palettes.neutral;
  const tones = dark
    ? { surfaceDim: 6, surfaceBright: 24, surfaceContainerLowest: 4, surfaceContainerLow: 10, surfaceContainer: 12, surfaceContainerHigh: 17, surfaceContainerHighest: 22 }
    : { surfaceDim: 87, surfaceBright: 98, surfaceContainerLowest: 100, surfaceContainerLow: 96, surfaceContainer: 94, surfaceContainerHigh: 92, surfaceContainerHighest: 90 };
  for (const [k, tone] of Object.entries(tones)) out[k] = hexFromArgb(n.tone(tone));
  return out;
}

export function applyTheme(s: Settings = settings.effective()): void {
  const root = document.documentElement;
  const plain = s.look === 'plain';
  root.dataset.look = s.look;
  root.dataset.density = s.density;
  root.dataset.motion = reducedMotion(s) ? 'reduced' : 'full';
  root.dataset.dark = String(prefersDark(s));
  // Durations in the stylesheet are multiplied by this, so a higher speed means a shorter wait.
  root.style.setProperty('--motion-scale', String(Math.round((1 / s.motionSpeed) * 100) / 100));
  const motion = motionVars(s.motion);
  for (const [k, v] of Object.entries(motion.vars)) root.style.setProperty(k, v);
  root.dataset.mOff = motion.off.join(' ');
  root.dataset.contrast = s.contrast ? 'more' : 'standard';
  root.dataset.ring = s.strongFocus ? 'strong' : 'standard';
  root.dataset.targets = s.largeTargets ? 'large' : 'standard';
  root.style.setProperty('--app-font-scale', String(s.fontScale));
  root.style.fontSize = `${16 * s.fontScale}px`;
  const plainSheet = document.getElementById('plain-look') as HTMLLinkElement | HTMLStyleElement | null;
  if (plainSheet) plainSheet.disabled = !plain;
  const modernSheet = document.getElementById('modern-look') as HTMLStyleElement | null;
  if (modernSheet) modernSheet.disabled = plain;
  if (plain) {
    for (const r of [...ROLES, ...CONTAINERS]) root.style.removeProperty(`--md-sys-color-${kebab(r as string)}`);
    // Stock controls and colours, in the theme the person chose.
    root.style.colorScheme = s.theme === 'system' ? 'light dark' : s.theme;
    return;
  }
  const scheme = schemeFor(s.seedColor, prefersDark(s));
  const solid = solidPanes(s);
  root.dataset.glass = solid ? 'solid' : 'clear';
  root.dataset.calm = String(s.adhd.lowStimulation);
  for (const [k, v] of Object.entries(scheme)) root.style.setProperty(`--md-sys-color-${kebab(k)}`, v);
  root.style.colorScheme = prefersDark(s) ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', scheme.surfaceContainerLow);
}

export function watchSystem(): void {
  if (typeof matchMedia !== 'function') return;
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => applyTheme());
  matchMedia('(prefers-reduced-transparency: reduce)').addEventListener('change', () => applyTheme());
}
