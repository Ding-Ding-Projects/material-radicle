// Turns the person's seed colour into a full Material 3 colour scheme, and applies the look,
// density, text size and motion choices. The plain look removes every custom style.
import { argbFromHex, hexFromArgb, themeFromSourceColor, Scheme } from '@material/material-color-utilities';
import { settings, Settings } from './settings';
import { motionVars } from './motion-model';

const ROLES: (keyof ReturnType<Scheme['toJSON']>)[] = [
  'primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer', 'secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer',
  'tertiary', 'onTertiary', 'tertiaryContainer', 'onTertiaryContainer', 'error', 'onError', 'errorContainer', 'onErrorContainer',
  'background', 'onBackground', 'surface', 'onSurface', 'surfaceVariant', 'onSurfaceVariant', 'outline', 'outlineVariant',
  'shadow', 'scrim', 'inverseSurface', 'inverseOnSurface', 'inversePrimary',
];

/** What the glass look puts in place of the solid surface tones: see styles/glass-tokens.css. */
const GLASS: Record<string, string> = {
  surface: 'var(--well)', surfaceContainerLowest: 'var(--well)', surfaceContainerLow: 'var(--pane)', surfaceContainer: 'var(--tint-1)',
  surfaceContainerHigh: 'var(--tint-2)', surfaceContainerHighest: 'var(--tint-3)', outlineVariant: 'var(--hair-line)',
  primaryContainer: 'var(--lit-tint)',
};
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

/** Solid panes instead of see-through ones: for More contrast, and when the system asks for it. */
export function solidPanes(s: Settings): boolean {
  return s.contrast || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-transparency: reduce)').matches);
}

export function schemeFor(seed: string, dark: boolean): Record<string, string> {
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
  const plainSheet = document.getElementById('plain-look') as HTMLLinkElement | null;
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
  for (const [k, v] of Object.entries(scheme)) root.style.setProperty(`--md-sys-color-${kebab(k)}`, (!solid && GLASS[k]) || v);
  // Large areas that have to stay solid use the tone itself.
  root.style.setProperty('--tone-surface', scheme.surface);
  root.style.colorScheme = prefersDark(s) ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', scheme.surface);
}

export function watchSystem(): void {
  if (typeof matchMedia !== 'function') return;
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => applyTheme());
  matchMedia('(prefers-reduced-transparency: reduce)').addEventListener('change', () => applyTheme());
}
