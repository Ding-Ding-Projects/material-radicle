// The kinds of movement in the app and what a person may tune about each. Pure data and checks,
// so the settings store, the editor and the tests share one definition.
export const KINDS = ['page', 'list', 'cards', 'dialogs', 'menus', 'sheets', 'tooltips', 'toasts', 'switches', 'tabs', 'charts', 'progress', 'pulses', 'hover', 'shine', 'result', 'open', 'glide', 'counts', 'graph', 'travel', 'reveal'] as const;
export type Kind = (typeof KINDS)[number];
export type Curve = [number, number, number, number];

export interface KindPrefs { on: boolean; duration: number; delay: number; stagger: number; curve: Curve; amount: number }
export interface MotionPrefs {
  on: boolean;
  profile: string;
  /** Only the kinds that differ from the shipped values. */
  kinds: Partial<Record<Kind, KindPrefs>>;
  saved: { name: string; kinds: Partial<Record<Kind, KindPrefs>> }[];
}

export const CURVES: Record<'standard' | 'emphasized' | 'spring' | 'linear', Curve> = {
  standard: [0.2, 0, 0, 1],
  emphasized: [0.3, 0, 0.1, 1],
  spring: [0.34, 1.56, 0.64, 1],
  linear: [0, 0, 1, 1],
};

const DURATION: Record<Kind, number> = { page: 300, list: 240, cards: 260, dialogs: 220, menus: 160, sheets: 280, tooltips: 120, toasts: 220, switches: 200, tabs: 200, charts: 700, progress: 1200, pulses: 1800, hover: 140, shine: 3600, result: 900, open: 320, glide: 260, counts: 200, graph: 520, travel: 520, reveal: 200 };

// A sheen that starts fast is over before it is seen, so it crosses the button at an even pace.
const SWEEP: Curve = [0.45, 0.05, 0.55, 0.95];

export const shipped = (k: Kind): KindPrefs => ({ on: true, duration: DURATION[k], delay: 0, stagger: k === 'list' || k === 'cards' ? 40 : 0, curve: [...(k === 'dialogs' || k === 'result' ? CURVES.spring : k === 'open' || k === 'travel' ? CURVES.emphasized : k === 'shine' ? SWEEP : CURVES.standard)] as Curve, amount: 1 });
export const DEFAULT_MOTION: MotionPrefs = { on: true, profile: 'standard', kinds: {}, saved: [] };

export const kindPrefs = (m: MotionPrefs, k: Kind): KindPrefs => m.kinds[k] ?? shipped(k);

export const PROFILES = ['calm', 'standard', 'expressive', 'playful'] as const;
export type Profile = (typeof PROFILES)[number];

export function profileKinds(p: Profile): MotionPrefs['kinds'] {
  if (p === 'standard') return {};
  const [time, amount, stagger, curve] = p === 'calm' ? [1.4, 0.4, 0.5, CURVES.standard] : p === 'expressive' ? [1.15, 1.5, 1.4, CURVES.emphasized] : [1.25, 1.9, 1.6, CURVES.spring];
  return Object.fromEntries(KINDS.map((k) => {
    const d = shipped(k);
    return [k, { ...d, duration: Math.round(d.duration * (time as number)), amount: amount as number, stagger: Math.round(d.stagger * (stagger as number)), curve: [...(curve as Curve)] as Curve }];
  }));
}

const num = (v: unknown, lo: number, hi: number, d: number) => Math.min(hi, Math.max(lo, typeof v === 'number' && Number.isFinite(v) ? v : d));

function cleanKinds(raw: unknown): MotionPrefs['kinds'] {
  const out: MotionPrefs['kinds'] = {};
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  for (const k of KINDS) {
    const v = r[k];
    if (!v || typeof v !== 'object') continue;
    const d = shipped(k);
    const c = Array.isArray(v.curve) && v.curve.length === 4 ? v.curve : d.curve;
    out[k] = {
      on: typeof v.on === 'boolean' ? v.on : true,
      duration: Math.round(num(v.duration, 50, 6000, d.duration)),
      delay: Math.round(num(v.delay, 0, 2000, d.delay)),
      stagger: Math.round(num(v.stagger, 0, 300, d.stagger)),
      curve: [num(c[0], 0, 1, d.curve[0]), num(c[1], -1, 2, d.curve[1]), num(c[2], 0, 1, d.curve[2]), num(c[3], -1, 2, d.curve[3])],
      amount: num(v.amount, 0, 2, 1),
    };
  }
  return out;
}

export function sanitizeMotion(raw: unknown): MotionPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const saved = Array.isArray(r.saved) ? r.saved : [];
  return {
    on: typeof r.on === 'boolean' ? r.on : true,
    profile: typeof r.profile === 'string' && r.profile.length <= 40 ? r.profile : 'standard',
    kinds: cleanKinds(r.kinds),
    saved: saved.filter((s) => s && typeof s.name === 'string' && s.name.trim() && s.name.length <= 40).slice(0, 20).map((s) => ({ name: s.name, kinds: cleanKinds(s.kinds) })),
  };
}

/** The style values each kind hands to the stylesheet, and the kinds that are switched off. */
export function motionVars(m: MotionPrefs): { vars: Record<string, string>; off: string[] } {
  const vars: Record<string, string> = {};
  for (const k of KINDS) {
    const p = kindPrefs(m, k);
    vars[`--m-${k}-dur`] = `${p.duration}ms`;
    vars[`--m-${k}-delay`] = `${p.delay}ms`;
    vars[`--m-${k}-stagger`] = `${p.stagger}ms`;
    vars[`--m-${k}-ease`] = `cubic-bezier(${p.curve.join(', ')})`;
    vars[`--m-${k}-amount`] = String(p.amount);
  }
  return { vars, off: KINDS.filter((k) => !kindPrefs(m, k).on) };
}

export const exportMotion = (m: MotionPrefs): string => JSON.stringify({ version: 1, motion: m }, null, 2);

export function parseMotion(text: string): MotionPrefs | null {
  if (text.length > 128 * 1024) return null;
  try {
    const v = JSON.parse(text);
    return v && v.version === 1 && v.motion && typeof v.motion === 'object' ? sanitizeMotion(v.motion) : null;
  } catch {
    return null;
  }
}
