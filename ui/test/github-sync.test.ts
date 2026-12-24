import { beforeEach, describe, expect, it } from 'vitest';
import { render, html } from 'lit';
import { bulk, byRules, chosen, cleanRules, GhRepo, matches, preview, Rule } from '../src/views/github-sync/rules';
import { githubSyncView, openRules, ruleText } from '../src/views/github-sync/view';
import { picks, refreshSync, syncState } from '../src/views/github-sync/state';
import { defaults, settings } from '../src/settings';
import { PAGES } from '../src/pages';
import { buildCommands } from '../src/commands';
import { destinations } from '../src/catalog';
import { ITEMS } from '../src/views/settings-items';

const NOW = Date.parse('2026-12-24T00:00:00Z');
const DAY = 86_400_000;
const repo = (name: string, extra: Partial<GhRepo> = {}): GhRepo => ({
  id: `https://api.github.com#${name}`, account: 'demo-octo', owner: 'demo-octo', ownerType: 'user', name, fullName: `demo-octo/${name}`, description: '', language: 'Go',
  bytes: 10 * 1024 * 1024, stars: 0, private: false, visibility: 'public', fork: false, archived: false, template: false, topics: [], pushedAt: NOW - DAY, defaultBranch: 'main', webUrl: '', ...extra,
});
const rule = (r: Partial<Rule>): Rule => ({ id: String(Math.random()), action: 'exclude', kind: 'name', value: '', ...r });
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 10)); };

beforeEach(() => { settings.set({ ...defaults, demo: true }); picks.reset(); });

describe('rules', () => {
  const all = [
    repo('app', { topics: ['radicle'] }), repo('old-site', { archived: true, pushedAt: NOW - 900 * DAY }), repo('ffmpeg', { fork: true, bytes: 640 * 1024 * 1024, language: 'C' }),
    repo('notes', { private: true, visibility: 'private', owner: 'demo-crew', fullName: 'demo-crew/notes' }), repo('site-backup'),
  ];

  it('let the last matching rule decide, and include by default', () => {
    const rules = [rule({ kind: 'flag', value: 'archived' }), rule({ kind: 'name', value: '^old-|-backup$', regex: true }), rule({ kind: 'topic', value: 'radicle', action: 'include' })];
    expect(all.map((r) => byRules(rules, r, NOW))).toEqual([true, false, true, true, false]);
    expect(byRules([], all[0], NOW)).toBe(true);
    expect(preview(rules, all, NOW)).toEqual({ picked: 3, privateCount: 1, publicCount: 2, left: 2 });
  });

  it('match each kind', () => {
    expect(matches(rule({ kind: 'owner', value: 'DEMO-CREW' }), all[3])).toBe(true);
    expect(matches(rule({ kind: 'size', value: '500', cmp: 'over' }), all[2])).toBe(true);
    expect(matches(rule({ kind: 'size', value: '500', cmp: 'under' }), all[2])).toBe(false);
    expect(matches(rule({ kind: 'language', value: 'c' }), all[2])).toBe(true);
    expect(matches(rule({ kind: 'visibility', value: 'private' }), all[3])).toBe(true);
    expect(matches(rule({ kind: 'pushed', value: '730', cmp: 'older' }), all[1], NOW)).toBe(true);
    expect(matches(rule({ kind: 'pushed', value: '30', cmp: 'newer' }), all[0], NOW)).toBe(true);
    expect(matches(rule({ kind: 'name', value: '(', regex: true }), all[0])).toBe(false);
    expect(matches(rule({ kind: 'flag', value: 'template' }), all[0])).toBe(false);
  });

  it('keep ticks by hand over the rules, and bulk tools change only what they name', () => {
    const rules = [rule({ kind: 'flag', value: 'fork' })];
    let manual = bulk.noArchived({}, all);
    expect(all.filter((r) => chosen(rules, manual, r, NOW)).map((r) => r.name)).toEqual(['app', 'notes', 'site-backup']);
    manual = bulk.invert(manual, all.slice(0, 2), (r) => chosen(rules, manual, r, NOW));
    expect(all.filter((r) => chosen(rules, manual, r, NOW)).map((r) => r.name)).toEqual(['old-site', 'notes', 'site-backup']);
    manual = bulk.all(manual, all);
    expect(all.every((r) => chosen(rules, manual, r, NOW))).toBe(true);
    manual = bulk.noForks(bulk.none(manual, all.slice(0, 1)), all);
    expect(all.filter((r) => chosen(rules, manual, r, NOW)).map((r) => r.name)).toEqual(['old-site', 'notes', 'site-backup']);
  });

  it('drop damaged stored rules and describe the good ones', () => {
    expect(cleanRules([{ kind: 'nope', action: 'include' }, { kind: 'topic', action: 'include', value: 'x' }, 'bad']).map((r) => r.kind)).toEqual(['topic']);
    expect(ruleText(rule({ kind: 'name', value: '^old-', regex: true }))).toBe('Name matches ^old-');
  });
});

describe('the page', () => {
  const mount = async () => {
    await refreshSync();
    const el = document.createElement('div');
    document.body.append(el);
    const draw = () => render(html`${githubSyncView(draw)}`, el);
    draw();
    await settle();
    draw();
    return { el, draw };
  };

  it('is a destination in the navigation, the palette, the new-tab list and settings search', () => {
    expect(PAGES.some((p) => p.id === 'github-sync')).toBe(true);
    expect(buildCommands().some((c) => c.id === 'page:github-sync' && c.label === 'Sync from GitHub')).toBe(true);
    expect(destinations().some((d) => d.href.includes('github-sync'))).toBe(true);
    expect(ITEMS.filter((i) => i.id.startsWith('gh-sync-')).map((i) => i.id)).toEqual(['gh-sync-private', 'gh-sync-ask', 'gh-sync-open']);
  });

  it('lists every repository with its details and sync state, and the resume notice', async () => {
    const { el } = await mount();
    expect(syncState()?.repos).toHaveLength(6);
    const rows = [...el.querySelectorAll('.sync-repo')];
    expect(rows).toHaveLength(6);
    expect(rows[0].textContent).toContain('demo-octo/demo-garden');
    expect(rows[0].textContent).toContain('Synced');
    expect(rows[2].textContent).toMatch(/needs split/i);
    expect(el.querySelector('.sync-notice')?.textContent).toContain('picked up where it stopped');
    expect(el.querySelector('.sync-queue')?.textContent).toContain('Waits for your yes');
    expect(el.textContent).toContain('encrypted storage');
    // Every dropdown is the app's own listbox.
    expect(el.querySelector('select')).toBeNull();
    expect(el.querySelectorAll('mr-select').length).toBeGreaterThanOrEqual(2);
  });

  it('counts ticks and bulk changes live', async () => {
    const { el, draw } = await mount();
    const status = () => el.querySelector('.sync-count')!.textContent!;
    expect(status()).toContain('6 of 6 will sync');
    const box = el.querySelector<HTMLInputElement>('.sync-repo input[type="checkbox"]')!;
    box.checked = false; box.dispatchEvent(new Event('change'));
    draw();
    expect(status()).toContain('5 of 6 will sync');
    const chips = [...el.querySelectorAll('md-filter-chip')] as HTMLElement[];
    chips.find((c) => c.getAttribute('label') === 'Leave out forks')!.click();
    draw();
    expect(status()).toContain('4 of 6 will sync');
  });

  it('works in the plain look, with flat dropdowns and stock controls', async () => {
    settings.set({ look: 'plain' });
    const { el } = await mount();
    expect([...el.querySelectorAll('mr-select')].every((s) => s.hasAttribute('plain'))).toBe(true);
    expect(el.querySelector('md-filled-button, md-filter-chip, md-switch')).toBeNull();
    expect(el.querySelectorAll('.sync-repo')).toHaveLength(6);
  });

  it('shows a live count while rules are edited in Advanced selection', async () => {
    await mount();
    openRules(() => {});
    await settle();
    const sheet = document.querySelector('.sync-rules-sheet')!;
    expect(sheet.querySelector('.sync-preview')!.textContent).toContain('pick 6 of 6');
    (sheet.querySelector('.sync-add-rule md-filled-tonal-button') as HTMLElement).click();
    await settle();
    // A new rule leaves out every repository of the first account.
    expect(document.querySelector('.sync-preview')!.textContent).toContain('pick 2 of 6');
    (document.querySelector('.sheet-close') as HTMLElement).click();
  });
});
