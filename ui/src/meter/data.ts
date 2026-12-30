// What Codex Reset (codex-reset.com, an independent community tracker) answers, checked field by
// field. Anything of the wrong type or out of range is left out, never guessed.
export const SOURCE = 'https://codex-reset.com/';
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const FIVE_HOURS = 5 * HOUR;
export const WEEK = 7 * DAY;

export type Kind = 'reset' | 'banked' | 'boost' | 'unlock' | 'credits' | 'note';
export const KINDS: Kind[] = ['reset', 'banked', 'boost', 'unlock', 'credits', 'note'];

export interface Forecast { day?: number; twoDays?: number; confidence?: string; lastReset?: number; made?: number }
export interface MeterEvent { id: string; at: number; kind: Kind; announced: boolean; summary: string; url?: string }

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const words = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, max) : undefined);
/** A share given as 0 to 1 or as 0 to 100 percent is told apart by the source's own field: it sends whole percent. */
const percent = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v) : undefined);
/** A moment in the past. One in the future is not a past reset, so it reads as missing. */
function past(v: unknown, now: number): number | undefined {
  const at = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(at) && at > Date.UTC(2024, 0, 1) && at <= now + 5 * 60_000 ? at : undefined;
}

export function readForecast(raw: unknown, now: number): Forecast {
  const r = obj(raw), p = obj(r.probabilities);
  return { day: percent(p.rounded_24h), twoDays: percent(p.rounded_48h), confidence: words(r.confidence, 40), lastReset: past(r.last_reset_at, now), made: past(r.updated_at, now) };
}

export function kindOf(group: unknown, type: unknown): Kind {
  const g = String(group ?? '').toLowerCase(), t = String(type ?? '').toLowerCase();
  if (/bank/.test(g) || /bank/.test(t)) return 'banked';
  return (KINDS as string[]).includes(g) && g !== 'banked' ? (g as Kind) : 'note';
}

export const MAX_EVENTS = 60;
export function readEvents(raw: unknown, now: number): MeterEvent[] {
  const list = obj(raw).events;
  const seen = new Set<string>();
  const out: MeterEvent[] = [];
  for (const item of Array.isArray(list) ? list.slice(0, 500) : []) {
    const e = obj(item);
    const id = typeof e.id === 'number' ? String(e.id) : words(e.id, 120), at = past(e.announced_at, now);
    if (!id || !at || seen.has(id)) continue;
    seen.add(id);
    const url = typeof e.url === 'string' && /^https:\/\/[^\s"'<>]+$/.test(e.url) && e.url.length < 500 ? e.url : undefined;
    out.push({ id, at, kind: kindOf(e.group, e.type), announced: e.announcement_state === 'announced', summary: words(e.summary, 200) ?? '', url });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, MAX_EVENTS);
}

/** Only an announced reset, or the source's own last reset time, counts as one. */
export function lastReset(forecast: Forecast | undefined, events: MeterEvent[]): number | undefined {
  const all = [forecast?.lastReset, ...events.filter((e) => e.kind === 'reset' && e.announced).map((e) => e.at)].filter((n): n is number => n !== undefined);
  return all.length ? Math.max(...all) : undefined;
}

/** "in 3h 20m", "3:20", "14:30", "2027-01-02 14:30": a moment ahead, no further than the window is long. */
export function parseTyped(input: string, now: number, longest: number): number | undefined {
  const s = input.trim().toLowerCase();
  if (!s) return undefined;
  let at: number | undefined;
  const span = /^(?:in\s+)?(?:(\d+)\s*(?:d|day|days|日))?\s*(?:(\d+)\s*(?:h|hr|hour|hours|個鐘|小時))?\s*(?:(\d+)\s*(?:m|min|minute|minutes|分鐘|分))?$/.exec(s);
  const clock = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (span && (span[1] || span[2] || span[3])) at = now + Number(span[1] ?? 0) * DAY + Number(span[2] ?? 0) * HOUR + Number(span[3] ?? 0) * 60_000;
  else if (clock && Number(clock[1]) < 24 && Number(clock[2]) < 60) {
    const d = new Date(now); d.setHours(Number(clock[1]), Number(clock[2]), 0, 0);
    at = d.getTime() <= now ? d.getTime() + DAY : d.getTime();
  } else {
    const m = /^(\d{4})-(\d{2})-(\d{2})[t ](\d{1,2}):(\d{2})$/.exec(s);
    if (m) { const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])); if (d.getMonth() === Number(m[2]) - 1) at = d.getTime(); }
  }
  return at !== undefined && at > now && at <= now + longest + 60_000 ? at : undefined;
}

/** How long, in the largest two or three parts: "2 d 4 h 12 min". */
export function parts(ms: number): { d: number; h: number; m: number; s: number } {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
}
