// Reads Codex Reset for the meter. One record per device holds the newest reading and when each
// address was last asked, so several windows together still ask each address at most once a minute.
import { createStore, obj } from '../personal/store';
import { Forecast, Kind, KINDS, MeterEvent, readEvents, readForecast, lastReset, FIVE_HOURS, WEEK } from './data';

const ADDRESSES = { forecast: 'https://codex-reset.com/api/forecast', timeline: 'https://codex-reset.com/api/timeline' } as const;
type Address = keyof typeof ADDRESSES;
/** The source asks for no more than one read a minute. The meter reads every five. */
export const FLOOR = 60_000;
export const EVERY = 5 * 60_000;
export const LONGEST = 200_000;

export interface Reading { asked: Record<Address, number>; ok: number; failed: number; tries: number; wait: number; forecast?: Forecast; forecastAt: number; events: MeterEvent[] }
export interface MeterPrefs {
  on: boolean; five: boolean; week: boolean;
  fiveAt: number; weekAt: number; fiveTyped: number; weekTyped: number;
  notify: boolean; notifyKinds: Kind[]; hide: Kind[];
  /** The newest event already told about; nothing older is celebrated again, also after a restart. */
  told: number;
}

const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const kinds = (v: unknown, d: Kind[]) => (Array.isArray(v) ? KINDS.filter((k) => v.includes(k)) : d);
export const prefs = createStore<MeterPrefs>('material-radicle.reset-meter.v1', (raw) => {
  const r = obj(raw);
  return { on: r.on !== false, five: r.five !== false, week: r.week !== false, fiveAt: n(r.fiveAt), weekAt: n(r.weekAt), fiveTyped: n(r.fiveTyped), weekTyped: n(r.weekTyped), notify: r.notify !== false, notifyKinds: kinds(r.notifyKinds, ['reset']), hide: kinds(r.hide, []), told: n(r.told) };
});
export const reading = createStore<Reading>('material-radicle.reset-reading.v1', (raw) => {
  const r = obj(raw), a = obj(r.asked), f = obj(r.forecast);
  const pct = (v: unknown) => (typeof v === 'number' && v >= 0 && v <= 100 ? v : undefined);
  return {
    asked: { forecast: n(a.forecast), timeline: n(a.timeline) }, ok: n(r.ok), failed: n(r.failed), tries: n(r.tries), wait: n(r.wait), forecastAt: n(r.forecastAt),
    forecast: r.forecast ? { day: pct(f.day), twoDays: pct(f.twoDays), confidence: typeof f.confidence === 'string' ? f.confidence : undefined, lastReset: n(f.lastReset) || undefined, made: n(f.made) || undefined } : undefined,
    events: (Array.isArray(r.events) ? r.events : []).map(obj).filter((e) => typeof e.id === 'string' && n(e.at) && KINDS.includes(e.kind as Kind)) as unknown as MeterEvent[],
  };
});

type Fetcher = (url: string) => Promise<{ status: number; retryAfter?: string | null; maxAge?: number; text(): Promise<string> }>;
const browser: Fetcher = async (url) => {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 10_000);
  try {
    // No cookies and no page address go along; the source learns only that somebody read it.
    const r = await fetch(url, { signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { accept: 'application/json' } });
    const text = await r.text();
    return { status: r.status, retryAfter: r.headers.get('retry-after'), text: async () => text };
  } finally { clearTimeout(timer); }
};
let fetcher: Fetcher = browser;
export const setFetcher = (f: Fetcher | null): void => { fetcher = f ?? browser; };

/** Seconds, or an HTTP date; between one minute and a day. */
export function waitFor(retryAfter: string | null | undefined, now: number): number {
  const s = Number(retryAfter);
  const ms = retryAfter ? (Number.isFinite(s) ? s * 1000 : Date.parse(retryAfter) - now) : 0;
  return Math.min(24 * 3600_000, Math.max(FLOOR, Number.isFinite(ms) ? ms : 0));
}

let running = false;
/**
 * Reads what is due. `soon` is a press of Try again: it may come before the five minutes are over,
 * never before the source's one minute, and never before the time the source asked to wait.
 */
export async function readSource(now = Date.now(), soon = false): Promise<void> {
  if (running || !prefs.get().on) return;
  const r = reading.get();
  if (now < r.wait) return;
  const gap = soon ? FLOOR : EVERY;
  const due = (Object.keys(ADDRESSES) as Address[]).filter((a) => now - r.asked[a] >= gap);
  if (!due.length) return;
  running = true;
  // Written before the request leaves, so another window that looks now sees it as asked.
  reading.update((x) => ({ ...x, asked: { ...x.asked, ...Object.fromEntries(due.map((a) => [a, now])) } }));
  try {
    for (const a of due) {
      const answer = await fetcher(ADDRESSES[a]);
      if (answer.status === 429 || answer.status >= 400) { fail(now, waitFor(answer.retryAfter, now)); return; }
      const text = await answer.text();
      if (text.length > LONGEST) { fail(now, 0); return; }
      const data: unknown = JSON.parse(text);
      reading.update((x) => (a === 'forecast' ? { ...x, forecast: readForecast(data, now), forecastAt: now, ok: now, failed: 0, tries: 0, wait: 0 } : { ...x, events: readEvents(data, now), ok: now, failed: 0, tries: 0, wait: 0 }));
    }
    tell();
  } catch { fail(now, 0); } finally { running = false; }
}
/** Each failure in a row waits twice as long as the one before, up to an hour. */
function fail(now: number, wait: number): void {
  reading.update((x) => ({ ...x, failed: now, tries: x.tries + 1, wait: now + Math.max(wait, Math.min(3600_000, FLOOR * 2 ** x.tries)) }));
}

type Teller = (e: MeterEvent) => void;
let teller: Teller = () => {};
export const onNews = (f: Teller): void => { teller = f; };
/** Tells about events newer than the last one told, oldest first. The very first reading tells nothing. */
export function tell(): void {
  const { events } = reading.get();
  if (!events.length) return;
  const { told } = prefs.get();
  prefs.update((p) => ({ ...p, told: Math.max(p.told, events[0].at) }));
  if (told) for (const e of [...events].reverse()) if (e.at > told) teller(e);
}

let watchers = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const wanted = () => prefs.get().on && (watchers > 0 || prefs.get().notify) && (typeof document === 'undefined' || document.visibilityState !== 'hidden' || prefs.get().notify);
const beat = () => { if (wanted()) void readSource(); };
/** Starts the one reader of this window. It asks only while the meter is on screen or notifications are on. */
export function startMeter(): void {
  if (timer) return;
  timer = setInterval(beat, 30_000);
  setTimeout(beat, 3000);
}
// A turn later: this runs while the page is being drawn, and asking at once would draw it again inside itself.
export function watchMeter(): () => void { watchers++; queueMicrotask(beat); return () => { watchers--; }; }

/** The person's own two windows: how full they are again, and whether a typed time has passed or is in doubt. */
export function mine(which: 'five' | 'week', now = Date.now()): { at: number; full: number; state: 'none' | 'running' | 'passed'; doubt: boolean } {
  const p = prefs.get(), at = which === 'five' ? p.fiveAt : p.weekAt, typed = which === 'five' ? p.fiveTyped : p.weekTyped, long = which === 'five' ? FIVE_HOURS : WEEK;
  const reset = lastReset(reading.get().forecast, reading.get().events);
  return { at, full: !at ? 0 : Math.min(100, Math.max(0, Math.round((1 - (at - now) / long) * 100))), state: !at ? 'none' : at > now ? 'running' : 'passed', doubt: !!at && at > now && reset !== undefined && reset > typed };
}
export function setMine(which: 'five' | 'week', at: number, now = Date.now()): void {
  prefs.update((p) => ({ ...p, ...(which === 'five' ? { fiveAt: at, fiveTyped: at ? now : 0 } : { weekAt: at, weekTyped: at ? now : 0 }) }));
}
