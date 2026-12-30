import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'lit';
import { kindOf, lastReset, parseTyped, readEvents, readForecast, DAY, FIVE_HOURS, HOUR, WEEK } from '../src/meter/data';
import { EVERY, FLOOR, mine, prefs, reading, readSource, setFetcher, setMine, tell, onNews, waitFor } from '../src/meter/source';
import { estimate, exportMeter, meterCard, meterView, sourceState } from '../src/meter/view';

const NOW = Date.UTC(2026, 11, 30, 12);
const iso = (at: number) => new Date(at).toISOString();
const event = (id: string, ago: number, o: object = {}) => ({ id, announced_at: iso(NOW - ago), announcement_state: 'announced', group: 'reset', type: 'global', summary: `Event ${id}`, url: 'https://example.org/a', ...o });
const answers = (forecast: unknown, timeline: unknown, status = 200, retryAfter: string | null = null) => {
  const asked: string[] = [];
  setFetcher(async (url) => { asked.push(url); return { status, retryAfter, text: async () => (typeof forecast === 'string' ? forecast : JSON.stringify(url.includes('forecast') ? forecast : timeline)) }; });
  return asked;
};
const forecast = { probabilities: { rounded_24h: 12, rounded_48h: 25 }, confidence: 'medium', last_reset_at: iso(NOW - 2 * DAY), updated_at: iso(NOW - HOUR) };
const draw = (t: any) => { const el = document.createElement('div'); document.body.append(el); render(t, el); return el; };

beforeEach(() => { vi.useFakeTimers({ now: NOW, toFake: ['Date'] }); localStorage.clear(); prefs.reset(); reading.reset(); document.body.innerHTML = ''; onNews(() => {}); });

describe('what the source says is checked', () => {
  it('leaves out wrong types, wild numbers and future resets', () => {
    expect(readForecast({ probabilities: { rounded_24h: 140, rounded_48h: '20' }, last_reset_at: iso(NOW + DAY), confidence: 5 }, NOW)).toEqual({ day: undefined, twoDays: undefined, confidence: undefined, lastReset: undefined, made: undefined });
    expect(readForecast(null, NOW).day).toBeUndefined();
    expect(readEvents({ events: [event('a', DAY), event('a', DAY), event('b', -DAY), { id: 'c' }, null, event('d', HOUR, { url: 'javascript:alert(1)' })] }, NOW).map((e) => [e.id, e.url])).toEqual([['d', undefined], ['a', 'https://example.org/a']]);
  });
  it('keeps every kind apart, and only an announced reset moves the meter', () => {
    expect([kindOf('reset', 'global'), kindOf('reset', 'banked_reset'), kindOf('boost', ''), kindOf('unlock', ''), kindOf('credits', ''), kindOf('else', 'x')]).toEqual(['reset', 'banked', 'boost', 'unlock', 'credits', 'note']);
    const list = readEvents({ events: [event('a', 5 * DAY), event('bank', DAY, { type: 'banked' }), event('rumour', HOUR, { announcement_state: 'expected' }), event('boost', HOUR, { group: 'boost' })] }, NOW);
    expect(lastReset(undefined, list)).toBe(NOW - 5 * DAY);
    expect(lastReset({ day: 99, lastReset: NOW - 6 * DAY }, list)).toBe(NOW - 5 * DAY);
  });
  it('reads typed times, and refuses ones outside the window', () => {
    expect(parseTyped('3h 20m', NOW, FIVE_HOURS)).toBe(NOW + 3 * HOUR + 20 * 60_000);
    expect(parseTyped('in 2 days 4 hours', NOW, WEEK)).toBe(NOW + 2 * DAY + 4 * HOUR);
    expect(parseTyped('6h', NOW, FIVE_HOURS)).toBeUndefined();
    for (const bad of ['', 'soon', '25:00', '2026-13-40 10:00', '-3h']) expect(parseTyped(bad, NOW, WEEK)).toBeUndefined();
  });
});

describe('how often it asks', () => {
  it('asks each address once in five minutes, and once a minute at most when pressed', async () => {
    const asked = answers(forecast, { events: [event('a', 2 * DAY)] });
    await readSource(NOW); await readSource(NOW + 1000); await readSource(NOW + 30_000, true);
    expect(asked).toEqual(['https://codex-reset.com/api/forecast', 'https://codex-reset.com/api/timeline']);
    await readSource(NOW + FLOOR, true); expect(asked).toHaveLength(4);
    await readSource(NOW + FLOOR + EVERY - 1); expect(asked).toHaveLength(4);
    await readSource(NOW + FLOOR + EVERY); expect(asked).toHaveLength(6);
  });
  it('sees what another window asked', async () => {
    const asked = answers(forecast, { events: [] });
    localStorage.setItem('material-radicle.reset-reading.v1', JSON.stringify({ asked: { forecast: NOW - 1000, timeline: NOW - 1000 } }));
    await readSource(NOW); expect(asked).toHaveLength(0);
  });
  it('waits as long as it is told to, and longer after each failure', async () => {
    const asked = answers({}, {}, 429, '600');
    await readSource(NOW); expect(asked).toHaveLength(1);
    await readSource(NOW + 599_000, true); expect(asked).toHaveLength(1);
    expect(waitFor('5', NOW)).toBe(FLOOR);
    await readSource(NOW + 600_000, true); expect(asked).toHaveLength(2);
  });
  it('asks nothing when reading is off, and no typed time leaves in a request', async () => {
    const asked = answers(forecast, { events: [] });
    prefs.update((p) => ({ ...p, on: false }));
    await readSource(NOW); expect(asked).toHaveLength(0);
    setMine('five', NOW + HOUR, NOW); prefs.update((p) => ({ ...p, on: true }));
    await readSource(NOW);
    for (const url of asked) expect(url).toMatch(/^https:\/\/codex-reset\.com\/api\/(forecast|timeline)$/);
  });
});

describe('what is told', () => {
  it('tells a new event once, never the old ones on the first reading, also after a restart', async () => {
    const told: string[] = []; onNews((e) => told.push(e.id));
    answers(forecast, { events: [event('old', 2 * DAY)] }); await readSource(NOW);
    expect(told).toEqual([]);
    answers(forecast, { events: [event('new', 0), event('old', 2 * DAY)] }); await readSource(NOW + EVERY);
    expect(told).toEqual(['new']);
    tell(); tell(); expect(told).toEqual(['new']);
  });
  it('knows a typed time that passed, and doubts one typed before a global reset', () => {
    setMine('week', NOW + DAY, NOW - DAY);
    reading.update((r) => ({ ...r, forecast: { lastReset: NOW - HOUR } }));
    expect(mine('week', NOW)).toMatchObject({ state: 'running', doubt: true });
    expect(mine('week', NOW + 2 * DAY)).toMatchObject({ state: 'passed', full: 100 });
    expect(mine('five', NOW).state).toBe('none');
  });
});

describe('what is shown', () => {
  it('names the source, the reading time and the estimate wherever the data stands', async () => {
    answers(forecast, { events: [event('a', 2 * DAY), event('b', DAY, { group: 'boost' })] }); await readSource(NOW);
    const page = draw(meterView(() => {}));
    expect(page.textContent).toMatch(/12%[\s\S]*25%/);
    expect(page.textContent).toContain('community guess, not a word from OpenAI');
    expect(page.textContent).toContain('Confidence: medium');
    expect(page.textContent).toContain('Read at');
    expect(page.querySelectorAll('.meter-news li')).toHaveLength(2);
    expect(page.querySelector('.meter-news [data-kind="boost"]')!.textContent).toContain('Boost');
    for (const el of [page, draw(meterCard())]) expect(el.querySelector('.meter-credit a')!.getAttribute('href')).toBe('https://codex-reset.com/');
    expect(JSON.parse(exportMeter())).toMatchObject({ source: 'https://codex-reset.com/', estimate: { is_an_estimate: true, within_24_hours: 12 } });
  });
  it('keeps the last known reading when the source is away, and hides an old chance', async () => {
    answers(forecast, { events: [event('a', 2 * DAY)] }); await readSource(NOW);
    answers('<html>', null); await readSource(NOW + EVERY);
    expect(sourceState(NOW + EVERY)).toMatchObject({ away: true, known: true });
    expect(draw(meterView(() => {})).textContent).toContain('Last known');
    expect(draw(estimate(NOW + DAY + 1) as any).textContent!.trim()).toBe('');
    expect(lastReset(reading.get().forecast, reading.get().events)).toBe(NOW - 2 * DAY);
  });
  it('says so when nothing was read, never 0%', () => {
    const page = draw(meterView(() => {}));
    expect(page.textContent).toContain('Nothing was read yet');
    expect(page.textContent).not.toContain('0%');
  });
  it('shows the first reading by itself when the page draws at once on every change', async () => {
    answers(forecast, { events: [event('a', 2 * DAY)] });
    const el = document.createElement('div'); document.body.append(el);
    const again = () => render(meterView(() => {}), el);
    const off = reading.subscribe(again);
    again();
    await new Promise((r) => setTimeout(r, 30));
    off();
    expect(el.querySelectorAll('mr-meter-watch')).toHaveLength(1);
    expect(el.textContent).toMatch(/12%[\s\S]*25%/);
    expect(el.textContent).not.toContain('Nothing was read yet');
    el.remove();
  });
});
