// Records, help, updates and guidance. Each block fails if its feature goes away.
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { render } from 'lit';
import { FORMATS, formatRows, parseRows } from '../src/records/formats';
import { zip, safeEntryName, crc32 } from '../src/records/zip';
import { Selection, plan } from '../src/records/selection';
import { parseDay, inRange } from '../src/records/filters';
import { history } from '../src/history';
import { trackSettings, restore, redact } from '../src/records/track';
import { settings } from '../src/settings';
import { CHANGELOG } from '../src/changelog';
import { flatChanges, toNotes } from '../src/views/changelog';
import { ARTICLES, inAppLink } from '../src/records/articles';
import { QUESTIONS } from '../src/records/faq';
import { cleanMarkdown, rendered } from '../src/records/rendered';
import { publishedReleases, describeBuild, compareVersions } from '../src/records/releases';
import { queue } from '../src/records/queue';
import { handOff, isSignInError } from '../src/records/push';
import { smoothPath, inWindow } from '../src/records/chart-math';
import { due, showTidy, NOTE_MS } from '../src/records/tidy';
import { TOUR } from '../src/records/tour';
import { SHORTCUTS, pressed, shortcut } from '../src/records/shortcuts';
import { contextMenu, record } from '../src/ui';
import { info } from '../src/c';
import { diagnosticsFrom } from '../src/records/problem-state';
import { checkRid, checkFolder } from '../src/records/validate';
import { PAGES } from '../src/pages';
import { buildCommands } from '../src/commands';
import { ITEMS } from '../src/views/settings-items';
import { hasKey, t, tr } from '../src/i18n';
import { RECORDS_COPY } from '../src/i18n-records';
import { historyView, changedParts } from '../src/views/history';
import { confusionView } from '../src/views/confusion';
import { notificationsView } from '../src/views/notifications';

/** Tests run from the ui folder. */
const repo = (path: string) => `${process.cwd()}/../${path}`;
const rows = [{ name: 'a,"b"', n: 1, nested: { x: [1, 2] } }, { name: '=SUM(A1)', n: -2 }];
const draw = (tpl: unknown) => { const el = document.createElement('div'); document.body.append(el); render(tpl as any, el); return el; };

beforeEach(() => { localStorage.clear(); document.body.innerHTML = ''; history.clear(); });

describe('export', () => {
  it('writes every format and reads back the ones that round-trip', () => {
    for (const f of FORMATS) expect(formatRows(f.id, 'rows', rows).length).toBeGreaterThan(10);
    expect(parseRows('json', formatRows('json', 'r', rows))).toEqual(rows);
    expect(parseRows('jsonl', formatRows('jsonl', 'r', rows))).toEqual(rows);
    for (const id of ['csv', 'tsv'] as const) expect((parseRows(id, formatRows(id, 'r', rows)) as any[])[1].name).toBe('=SUM(A1)');
    expect(formatRows('csv', 'r', rows)).toContain("'=SUM(A1)");
    expect(formatRows('csv', 'r', rows)).toContain(',-2');
  });
  it('keeps every column in Markdown', () => {
    const wide = [Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`c${i}`, i]))];
    expect(formatRows('md', 'r', wide)).toContain('c11');
  });
  it('packs a ZIP whose names stay inside the folder', () => {
    expect(safeEntryName('../../C:/x/y.txt')).not.toContain('..');
    const z = zip([{ name: 'a.txt', text: 'hello' }]);
    expect([...z.slice(0, 4)]).toEqual([0x50, 0x4b, 3, 4]);
    expect(crc32(new TextEncoder().encode('hello'))).toBe(0x3610a686);
  });
});

describe('selection and bulk actions', () => {
  it('selects a range with shift and lists what is skipped', () => {
    const s = new Selection();
    s.toggle('a', ['a', 'b', 'c']);
    s.toggle('c', ['a', 'b', 'c'], true);
    expect([...s.ids]).toEqual(['a', 'b', 'c']);
    s.invert(['a', 'b']);
    expect([...s.ids]).toEqual(['c']);
    const p = plan([1, 2], { id: 'x', label: 'x', skip: (n) => (n === 2 ? 'no' : null), run: () => {} });
    expect(p.doing).toEqual([1]);
    expect(p.skipped[0].why).toBe('no');
  });
  it('is on the history and notification pages', () => {
    history.add('git', 'git-fetch');
    expect(draw(historyView(() => {})).querySelectorAll('.row-check').length).toBe(1);
    expect(draw(historyView(() => {})).querySelector('.bulk-bar')).toBeTruthy();
  });
});

describe('history', () => {
  it('records a setting change and puts the old value back as a new line', () => {
    trackSettings();
    const before = settings.get().density;
    settings.set({ density: 'compact' });
    const line = history.all().find((e) => e.key === 'density')!;
    expect(line.before).toBe(before);
    expect(restore(line)).toBe(true);
    expect(settings.get().density).toBe(before);
    expect(history.all()[0].kind).toBe('restore');
    expect(redact('http://me:pw@host')).toBe('http://***@host');
    // Where panels sit is window bookkeeping, not a change the person made.
    const lines = history.all().length;
    settings.set({ workspace: { ...settings.get().workspace } });
    expect(history.all().length).toBe(lines);
  });
  it('reads typed dates and rejects dates that do not exist', () => {
    expect(parseDay('3 December 2026')).toBe('2026-12-03');
    expect(parseDay('2026-02-30')).toBeNull();
    expect(inRange('2026-12-03', { from: '2026-12-01', to: 'nonsense' })).toBe(true);
  });
});

describe('history lines', () => {
  it('writes one line for a setting the page also records, and one for a slider drag', async () => {
    trackSettings();
    await Promise.resolve();
    settings.set({ density: settings.get().density === 'compact' ? 'comfortable' : 'compact' });
    record('setting', 'density');
    expect(history.all()).toHaveLength(1);
    await Promise.resolve();
    history.clear();
    for (const fontScale of [1.1, 1.2, 1.3]) settings.set({ fontScale });
    expect(history.all()).toHaveLength(1);
    expect(history.all()[0]).toMatchObject({ before: 1, after: 1.3 });
  });
  it('names every setting and every kind of line in words', () => {
    const skipped = ['version', 'lookEdition', 'openTabs', 'pinnedTabs', 'closedTabs', 'everOffered', 'recentCommands', 'lastCleanReminder', 'tidySince', 'tourStep', 'setupStep', 'onboarded', 'tourDone', 'locks', 'schoolMode', 'workspace'];
    for (const key of Object.keys(settings.get()).filter((k) => !skipped.includes(k))) expect(hasKey(`history.key.${key}`), key).toBe(true);
    for (const kind of ['setting', 'restore', 'export', 'git', 'action', 'layout', 'drawing', 'extension', 'preset', 'draft', 'editor', 'wording', 'update', 'appearance', 'authenticator', 'actions', 'lock', 'ticket']) expect(hasKey(`history.kind.${kind}`), kind).toBe(true);
  });
});

describe('a changed group of settings', () => {
  it('shows only the parts that differ', () => {
    expect(changedParts({ on: true, kinds: { shine: { on: false } } }, { on: true, kinds: {} })).toEqual(['kinds.shine: {"on":false}']);
    expect(changedParts({ a: 1, b: 2 }, { a: 1, b: 3 })).toEqual(['b: 2']);
    expect(changedParts('dark', 'light')).toEqual(['dark']);
  });
});

describe('nothing private leaves in a file', () => {
  it('takes passwords and tokens out of addresses and messages', () => {
    const out = JSON.stringify(redact([{ detail: 'fatal: https://ghp_abcdefghijklmnopqrstuvwx@github.com/a.git', url: 'ssh://me:p@ss@host/x', api: 'https://h/x?token=abc123&page=2' }]));
    for (const secret of ['ghp_', 'p@ss', 'ss@host', 'abc123']) expect(out).not.toContain(secret);
    expect(out).toContain('page=2');
    expect(redact('ssh://git@github.com/a and me@example.org')).toBe('ssh://git@github.com/a and me@example.org');
  });
  it('keeps formulas, markup and broken addresses harmless', () => {
    expect(formatRows('csv', 'x', [{ '=cmd': '\t=1' }])).toBe("'=cmd\n'\t=1\n");
    expect(formatRows('md', 'x', [{ a: '<img src=x onerror=1>' }])).not.toContain('<img');
    const c = cleanMarkdown('<div class="scrim">x</div> [a](//[)', { base: 'https://example.org/' });
    expect(c.html).not.toContain('scrim');
    expect(c.html).not.toContain('href');
    expect(safeEntryName('C:/x/..\\y')).toBe('x/y');
  });
});

describe('tidy note', () => {
  it('leaves by itself', () => {
    vi.useFakeTimers();
    showTidy();
    expect(document.querySelector('.tidy-note')).toBeTruthy();
    vi.advanceTimersByTime(NOTE_MS);
    expect(document.querySelector('.tidy-note')).toBeNull();
    vi.useRealTimers();
  });
});

describe('changelog', () => {
  it('links every entry to a commit that exists in this repository', () => {
    for (const r of CHANGELOG) for (const i of r.items) {
      expect(i.sha, i.text).toMatch(/^[0-9a-f]{40}$/);
      // A shallow checkout cannot answer for old commits.
      const shallow = execFileSync('git', ['rev-parse', '--is-shallow-repository']).toString().trim() === 'true';
      if (!shallow) expect(execFileSync('git', ['cat-file', '-t', i.sha!]).toString().trim()).toBe('commit');
    }
    expect(toNotes(flatChanges(), { from: '', to: '' }, '')).toContain(CHANGELOG[0].items[0].sha);
  });
});

describe('help and questions', () => {
  it('bundles every article under docs and resolves links between them', () => {
    const count = (dir: string): number => readdirSync(dir, { withFileTypes: true }).reduce((n, d) => n + (d.isDirectory() ? count(`${dir}/${d.name}`) : d.name.endsWith('.md') ? 1 : 0), 0);
    expect(ARTICLES.length).toBe(count(repo('docs')));
    for (const a of ARTICLES) { expect(a.title, a.path).not.toBe(a.id); expect(a.body.startsWith('---'), a.path).toBe(false); }
    const from = ARTICLES.find((a) => a.path === 'docs/features/help-and-tour.md')!;
    expect(inAppLink(from, '../faq.md')).toBe('#/help/faq');
  });
  it('has no empty answer, and the README carries the same questions', () => {
    expect(QUESTIONS.length).toBeGreaterThan(5);
    const readme = readFileSync(repo('README.md'), 'utf8');
    for (const q of QUESTIONS) { expect(q.a.length).toBeGreaterThan(20); expect(readme).toContain(`<summary>${q.q}</summary>`); }
  });
});

describe('text written elsewhere', () => {
  it('adds emoji, resolves links, removes scripts and says so', () => {
    const c = cleanMarkdown(':tada: [a](b.md) `:tada:` <img src=x onerror=alert(1)><script>x</script>', { base: 'https://example.org/repo/' });
    expect(c.html).toContain('🎉');
    expect(c.html).toContain('<code>:tada:</code>');
    expect(c.html).toContain('https://example.org/repo/b.md');
    expect(c.html).not.toContain('onerror');
    expect(c.removed).toBeGreaterThan(0);
    expect(draw(rendered('', { label: 'x' })).textContent).toContain(t('rendered.empty'));
  });
});

describe('updates', () => {
  const asset = (name: string) => ({ name, size: 10 });
  const release = (tag: string, extra = {}) => ({ tag_name: tag, assets: [asset('RELEASES'), asset('X-full.nupkg')], ...extra });
  it('offers published releases only', () => {
    const list = publishedReleases([release('desktop-v0.1.9-9-abc'), release('desktop-v0.1.11-11-abc'), release('desktop-v0.2.0-local-abc'), release('desktop-v0.3.0-3-abc', { draft: true }), release('desktop-v0.4.0-4-abc', { prerelease: true }), { tag_name: 'desktop-v0.5.0-5-abc', assets: [] }]);
    expect(list.map((r) => r.version)).toEqual(['0.1.11', '0.1.9']);
    expect(compareVersions('0.1.10', '0.1.9')).toBeGreaterThan(0);
  });
  it('describes the build on its way', () => {
    const run = { run_number: 7, status: 'in_progress', run_started_at: new Date(0).toISOString(), updated_at: new Date(60_000).toISOString() };
    const jobs = [{ steps: [{ name: 'Checkout', status: 'completed', conclusion: 'success' }, { name: 'Build', status: 'in_progress' }] }];
    expect(describeBuild([run], jobs, '0.1.0', 120_000).state).toBe('building');
    expect(describeBuild([run], jobs, '0.1.0', 4_000_000).state).toBe('stalled');
    expect(describeBuild([{ ...run, status: 'completed', conclusion: 'failure' }], jobs, '0.1.0', 1).state).toBe('failed');
    expect(describeBuild([{ ...run, status: 'completed', conclusion: 'success' }], [], '0.1.7', 1).state).toBe('none');
    // A finished build reports how long it took, not the time since it began.
    const done = describeBuild([{ ...run, status: 'completed', conclusion: 'success', run_started_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:06:00Z' }], [], '0.1.0', Date.parse('2026-01-02T00:00:00Z'));
    expect(done.elapsed).toBe(360);
  });
  it('numbers each release in the release workflow', () => {
    expect(readFileSync(repo('.github/workflows/desktop-release.yml'), 'utf8')).toContain('npm version "0.1.${{ github.run_number }}"');
  });
});

describe('queue and push', () => {
  it('runs what waited, and pauses it when the action before fails', async () => {
    const ran: string[] = [];
    queue.setRunner(async (op) => { ran.push(op.op); return true; });
    let finish!: (ok: boolean) => void;
    const first = queue.hold('d', 'Fetch', () => new Promise<boolean>((r) => (finish = r)));
    queue.add('d', { op: 'git-pull', dir: 'd' }, 'Pull');
    expect(ran).toEqual([]);
    finish(true);
    await first;
    await Promise.resolve();
    expect(ran).toEqual(['git-pull']);
    const bad = queue.hold('e', 'Fetch', () => new Promise<boolean>((r) => (finish = r)));
    queue.add('e', { op: 'git-push', dir: 'e' }, 'Push');
    finish(false);
    await bad;
    expect(queue.find('e', 'Push')?.paused).toBe('failed');
    queue.clear();
  });
  it('writes a hand-off that forbids anything destructive', () => {
    const note = handOff('proj', 'rad', 'main', 'fatal: https://u:p@h refused');
    for (const part of ['rad', 'main', 'Do not force push', 'Do not rewrite or drop', 'Do not switch']) expect(note).toContain(part);
    expect(note).not.toContain('u:p');
    expect(isSignInError('Permission denied (publickey)')).toBe(true);
  });
});

describe('chart, reminder, tour', () => {
  it('draws through the measured values only', () => {
    expect(smoothPath([[0, 10], [10, 0]])).toBe('M0.0,10.0 C5.0,10.0 5.0,0.0 10.0,0.0');
    expect(inWindow([{ at: 0, v: 1 }, { at: 100_000, v: 2 }], 60_000, 100_000)).toHaveLength(1);
  });
  it('reminds after three hours, not before, and never more often', () => {
    const s = { ...settings.get(), tidy: true, tidyHours: 3, tidyQuiet: false, tidySince: 1000, lastCleanReminder: 0 };
    const h = 3_600_000;
    expect(due(s, 1000 + 2 * h, false)).toBe(false);
    expect(due(s, 1000 + 3 * h, false)).toBe(true);
    expect(due(s, 1000 + 3 * h, true)).toBe(false);
    expect(due({ ...s, lastCleanReminder: 1000 + 3 * h }, 1000 + 5 * h, false)).toBe(false);
    expect(due({ ...s, tidy: false }, 1000 + 30 * h, false)).toBe(false);
    for (const key of ['clean.reminder.product', 'clean.reminder.expectations']) expect(tr(key, 'yue').length).toBeGreaterThan(4);
  });
  it('has words for every tour step', () => {
    for (const s of TOUR) for (const part of ['title', 'body']) expect(hasKey(`tour.${s.key}.${part}`)).toBe(true);
  });
});

describe('menus and guidance', () => {
  it('prints the shortcut that is really bound', () => {
    expect(new Set(SHORTCUTS.map((s) => s.id)).size).toBe(SHORTCUTS.length);
    expect(pressed(new KeyboardEvent('keydown', { key: 'w', ctrlKey: true }))).toBe('closeTab');
    expect(shortcut('closeTab')).toBe('Ctrl+W');
  });
  it('opens a menu with a filter and gives focus back', () => {
    const b = document.createElement('button');
    document.body.append(b);
    b.focus();
    contextMenu(0, 0, [{ label: 'One', run: () => {} }, { label: 'Two', shortcut: 'Ctrl+W', run: () => {} }]);
    const menu = document.querySelector('.context-menu')!;
    expect(menu.querySelector('.search-box')).toBeTruthy();
    expect(menu.querySelectorAll('[role="menuitem"]')).toHaveLength(2);
    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector('.context-menu')).toBeNull();
    expect(document.activeElement).toBe(b);
  });
  it('opens an information panel beside the button and closes it', () => {
    const button = draw(info('Explains', { steps: ['one'] })).querySelector<HTMLElement>('.info')!;
    button.click();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('.guide-panel')!.textContent).toContain('one');
    button.click();
    expect(document.querySelector('.guide-panel')).toBeNull();
  });
  it('checks values while they are typed', () => {
    expect(checkRid('abc')).toBe('guide.rid.prefix');
    expect(checkRid('rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5')).toBe('');
    expect(checkFolder('.x')).toBe('guide.folder.bad');
  });
});

describe('problem log', () => {
  it('keeps only a category and an operation name', () => {
    const list = [{ id: 1, kind: 'Action', title: 'git-push', steps: [], state: 'failed' as const, error: 'secret /home/me', started: 1 }, { id: 2, kind: 'Fetch', title: '/repos/rad:z123', steps: [], state: 'failed' as const, started: 2 }];
    const out = JSON.stringify(diagnosticsFrom(list));
    expect(out).toContain('git-push');
    expect(out).not.toContain('secret');
    expect(out).not.toContain('rad:z');
  });
});

describe('every page can be reached', () => {
  it('lists the pages and settings in the palette, with both languages', () => {
    const commands = JSON.stringify(buildCommands([], { newTab: () => {} } as any));
    for (const id of ['history', 'changelog', 'help', 'updates', 'questions', 'problems', 'data', 'activity']) {
      expect(PAGES.some((p) => p.id === id), id).toBe(true);
      expect(commands).toContain(id);
    }
    // The page of what is going on is named by its emoji alone, everywhere a page is named.
    const now = PAGES.find((p) => p.id === 'activity')!;
    expect(now.emojiOnly).toBe('🐤');
    expect(buildCommands([], { newTab: () => {} } as any).find((c) => c.id === 'page:activity')!.label).toBe('🐤');
    expect(draw(confusionView()).querySelector('h1')!.textContent).toBe('🐤');
    for (const id of ['tidy', 'tidyHours', 'tidyQuiet', 'autoUpdate', 'tour']) expect(ITEMS.some((i) => i.id === id), id).toBe(true);
    for (const [key, [en, yue]] of Object.entries(RECORDS_COPY)) { expect(hasKey(key)).toBe(true); expect(en && yue, key).toBeTruthy(); }
    expect(draw(notificationsView(() => {})).textContent).toBeTruthy();
  });
});
