import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { closeKeys, closeOthers, reopenLast, togglePin, moveTo, moveBy, initTabs, closeTab, ensureTab, TabState } from '../src/tabs';
import { settings, sanitize, defaults } from '../src/settings';
import { parseSettingsImport, exportSettings } from '../src/settings-io';
import { runRegex, patternError } from '../src/regex/engine';
import { runWithLimit, TOO_SLOW, NO_WORKER, WorkerLike } from '../src/regex/runner';
import { newSearch, filterBy } from '../src/regex/search-box';
import { notifications, filterNotices, noticeFromJob } from '../src/notifications';
import { withRecents, Command } from '../src/commands';
import { formatTime } from '../src/ui';
import { storePin, checkPin, PIN_KEY } from '../src/school-pin';
import { drafts } from '../src/drafts';
import { hasKey } from '../src/i18n';

const state = (openTabs: string[], pinnedTabs: string[] = [], closedTabs: string[] = []): TabState => ({ openTabs, pinnedTabs, closedTabs });

describe('tabs', () => {
  it('keeps pinned tabs first and safe from closing', () => {
    const s = togglePin(state(['a', 'b', 'c']), 'c');
    expect(s.openTabs).toEqual(['c', 'a', 'b']);
    expect(closeKeys(s, ['c', 'a']).openTabs).toEqual(['c', 'b']);
    expect(closeOthers(s, 'b').openTabs).toEqual(['c', 'b']);
  });
  it('reopens in the reverse order of closing', () => {
    let s = closeKeys(closeKeys(state(['a', 'b', 'c']), ['a']), ['b']);
    const first = reopenLast(s);
    expect(first.key).toBe('b');
    expect(reopenLast(first.state).key).toBe('a');
    expect(reopenLast(state(['a'])).key).toBeUndefined();
  });
  it('moves tabs only within their group', () => {
    const s = togglePin(state(['a', 'b', 'c']), 'a');
    expect(moveTo(s, 'c', 'b').openTabs).toEqual(['a', 'c', 'b']);
    expect(moveTo(s, 'b', 'a')).toBe(s);
    expect(moveBy(s, 'c', 1)).toBe(s);
  });
  it('does not bring back a tab the person closed', () => {
    settings.set({ openTabs: [], pinnedTabs: [], closedTabs: [], everOffered: [] });
    location.hash = '#/home';
    initTabs();
    closeTab('git');
    initTabs();
    expect(settings.get().openTabs).not.toContain('git');
    ensureTab('git');
    expect(settings.get().closedTabs).not.toContain('git');
  });
});

describe('settings file', () => {
  beforeEach(() => settings.set({ ...defaults }));
  it('round-trips its own export', () => {
    settings.set({ density: 'compact', motionSpeed: 1.5 });
    const r = parseSettingsImport(exportSettings());
    expect(r.ok && r.rejected).toEqual([]);
    expect(r.ok && r.patch.density).toBe('compact');
  });
  it('lists bad and unknown values and never touches School mode', () => {
    const r = parseSettingsImport(JSON.stringify({ version: 1, theme: 'purple', density: 'compact', schoolMode: false, extra: 1 }));
    expect(r.ok && r.rejected).toEqual(['theme']);
    expect(r.ok && r.unknown).toEqual(['extra']);
    expect(r.ok && Object.keys(r.patch).sort()).toEqual(['density', 'version'].filter((k) => k !== 'version'));
  });
  it('refuses files that are not settings', () => {
    for (const text of ['{', '[]', '{"theme":"dark"}', '{"version":1}']) expect(parseSettingsImport(text).ok).toBe(false);
  });
  it('keeps School mode when everything is reset', () => {
    settings.set({ schoolMode: true, theme: 'dark' });
    settings.reset();
    expect(settings.get().schoolMode).toBe(true);
    expect(settings.get().theme).toBe('system');
    settings.set({ schoolMode: false });
  });
  it('refuses a time zone the browser does not know', () => {
    expect(sanitize({ timeZone: 'Mars/Base' }).timeZone).toBe('America/Toronto');
  });
});

describe('time', () => {
  it('shows Toronto time on a 24-hour clock by default and follows the settings', () => {
    settings.set({ ...defaults });
    const at = Date.UTC(2026, 0, 15, 5, 7);
    expect(formatTime(at)).toBe('2026-01-15 00:07 EST');
    expect(formatTime(Date.UTC(2026, 6, 1, 20, 0), { zone: false })).toBe('2026-07-01 16:00');
    settings.set({ clock: '12', timeZone: 'UTC' });
    expect(formatTime(at, { date: false, zone: false })).toBe('05:07 AM');
    settings.set({ ...defaults });
  });
});

describe('regex search', () => {
  it('finds ranges and reports bad patterns', () => {
    expect(runRegex({ pattern: 'a+', flags: 'gi', texts: ['bAaa a', 'x'] }).matches).toEqual([{ ranges: [[1, 4], [5, 6]] }, null]);
    expect(patternError('(', '')).toBeTruthy();
    expect(patternError('x'.repeat(600), '')).toBeTruthy();
    expect(runRegex({ pattern: '^', flags: 'gm', texts: ['a\nb'] }).matches[0]?.ranges.length).toBe(2);
  });
  it('stops a worker that takes too long', async () => {
    const terminate = vi.fn();
    const stuck = async (): Promise<WorkerLike> => ({ postMessage() {}, terminate, onmessage: null, onerror: null });
    const a = await runWithLimit({ pattern: '(a+)+$', flags: '', texts: ['aaaa!'] }, stuck, 20);
    expect(a.error).toBe(TOO_SLOW);
    expect(terminate).toHaveBeenCalled();
  });
  it('says so when workers are not available', async () => {
    const a = await runWithLimit({ pattern: 'a', flags: '', texts: ['a'] }, async () => { throw new Error('blocked'); });
    expect(a.error).toBe(NO_WORKER);
  });
  it('filters plain text at once and patterns when the worker answers', async () => {
    const answering = async (): Promise<WorkerLike> => {
      const w: WorkerLike = { onmessage: null, onerror: null, terminate() {}, postMessage(job) { queueMicrotask(() => w.onmessage?.({ data: runRegex(job) })); } };
      return w;
    };
    const s = newSearch();
    s.text = 'GAR';
    expect(filterBy(s, ['garden', 'lamp'], (x) => x, () => {}).items).toEqual(['garden']);
    s.regex = true;
    s.text = '^l';
    await new Promise<void>((done) => { expect(filterBy(s, ['garden', 'lamp'], (x) => x, done, answering).pending).toBe(true); });
    expect(filterBy(s, ['garden', 'lamp'], (x) => x, () => {}, answering).items).toEqual(['lamp']);
  });
});

describe('notifications', () => {
  beforeEach(() => notifications.clear());
  it('collapses repeats, counts unread and filters', () => {
    notifications.add({ source: 'fetch', tone: 'error', title: 'x', href: '#/confusion' }, 1000);
    notifications.add({ source: 'fetch', tone: 'error', title: 'x', href: '#/confusion' }, 2000);
    notifications.add({ source: 'watch', tone: 'info', title: 'y', href: '#/repos' }, 3000);
    expect(notifications.all().length).toBe(2);
    expect(filterNotices(notifications.all(), 'problems').map((n) => n.title)).toEqual(['x']);
    notifications.markRead(notifications.all()[0].id);
    expect(notifications.unread()).toBe(1);
  });
  it('ignores ordinary successful loading', () => {
    const job = { id: 1, kind: 'Fetch', title: '/repos', steps: [], state: 'done' as const, started: 0 };
    expect(noticeFromJob(job)).toBeNull();
    expect(noticeFromJob({ ...job, state: 'failed' })?.tone).toBe('error');
  });
});

describe('palette', () => {
  it('puts recent commands first without listing them twice', () => {
    const list: Command[] = ['a', 'b', 'c'].map((id) => ({ id, group: 'actions', label: id, run() {} }));
    expect(withRecents(list, ['c', 'gone']).map((x) => `${x.command.id}:${x.recent}`)).toEqual(['c:true', 'a:false', 'b:false']);
  });
});

describe('School mode PIN', () => {
  it('stores a salted hash, not the PIN', async () => {
    await storePin('2468');
    const first = localStorage.getItem(PIN_KEY)!;
    // Whole values, since the random digits of a hash can hold the PIN's four by chance.
    expect(first.split(/[^0-9A-Za-z+/=]+/)).not.toContain('2468');
    expect(first.length).toBeGreaterThan(60);
    expect(await checkPin('2468')).toBe(true);
    expect(await checkPin('1357')).toBe(false);
    await storePin('2468');
    expect(localStorage.getItem(PIN_KEY)).not.toBe(first);
  });
});

describe('unsent text', () => {
  it('comes back when the page is drawn again, and is forgotten when emptied', () => {
    const root = document.createElement('div');
    document.body.append(root);
    drafts.start(root);
    location.hash = '#/repos';
    const make = () => { root.innerHTML = '<label><span>Comment</span><textarea></textarea></label>'; drafts.sync(root); return root.querySelector('textarea')!; };
    const first = make();
    first.value = 'half written';
    first.dispatchEvent(new Event('input', { bubbles: true }));
    expect(drafts.has('repos')).toBe(true);
    const second = make();
    expect(second.value).toBe('half written');
    second.value = '';
    drafts.sync(root);
    expect(drafts.has('repos')).toBe(false);
    root.remove();
  });
});

describe('wording keys', () => {
  it('has copy for every key the source asks for', () => {
    const files: string[] = [];
    const walk = (dir: string) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.ts')) files.push(p); } };
    walk(join(__dirname, '..', 'src'));
    const missing = new Set<string>();
    for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/(?<![\w.])(?:t|tf|tr)\('([\w.-]+)'/g)) if (!hasKey(m[1])) missing.add(m[1]);
    for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/(?:label|help|key): '((?:set|regex)\.[\w.-]+)'/g)) if (!hasKey(m[1])) missing.add(m[1]);
    expect([...missing]).toEqual([]);
  });
});
