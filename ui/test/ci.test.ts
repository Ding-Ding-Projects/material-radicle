import { beforeEach, describe, expect, it } from 'vitest';
import { render, html } from 'lit';
import { ci, commitVerdict, refreshCi, verdict, CiRun } from '../src/ci';
import { ciView, verdictBadge } from '../src/views/ci';
import { defaults, settings } from '../src/settings';
import { PAGES } from '../src/pages';
import { buildCommands } from '../src/commands';
import { destinations } from '../src/catalog';
import { ITEMS } from '../src/views/settings-items';

const draw = (view: unknown) => { const el = document.createElement('div'); render(html`${view}`, el); document.body.append(el); return el; };
const run = (extra: Partial<CiRun>): CiRun => ({ id: 'r', adapterRunId: null, url: null, rid: 'rad:z3abc', repo: 'demo', at: '', kind: 'branch', branch: 'main', commit: 'a'.repeat(40), patch: null, revision: null, who: null, state: 'finished', result: 'success', job: null, timedOut: false, ...extra });

beforeEach(() => { settings.set({ ...defaults, demo: true }); document.body.innerHTML = ''; });

describe('Radicle CI', () => {
  it('names each run state', () => {
    expect(verdict(run({}))).toBe('passed');
    expect(verdict(run({ result: 'failure' }))).toBe('failed');
    expect(verdict(run({ state: 'running', result: null }))).toBe('running');
    expect(verdict(run({ state: 'triggered', result: null }))).toBe('waiting');
  });

  it('a failed job wins over a passed one for the same commit', () => {
    const sha = 'b'.repeat(40);
    expect(commitVerdict([{ commit: sha, node: 'x', run: '1', status: 'passed', log: null }, { commit: sha, node: 'y', run: '2', status: 'failed', log: null }], sha)).toBe('failed');
    expect(commitVerdict([], sha)).toBeNull();
  });

  it('is a page in the rail, the palette, the catalog and settings search', () => {
    expect(PAGES.some((p) => p.id === 'ci')).toBe(true);
    expect(buildCommands().some((c) => c.id === 'page:ci')).toBe(true);
    expect(destinations().some((d) => d.href.includes('ci'))).toBe(true);
    expect(ITEMS.some((i) => i.id === 'ci' && i.section === 'connection')).toBe(true);
  });

  it('shows the demo runs, the log and the settings with custom dropdowns only', async () => {
    await refreshCi();
    expect(ci.runs.length).toBe(3);
    const el = draw(ciView(() => {}));
    expect(el.textContent).toContain('demo-garden');
    expect(el.querySelectorAll('.ci-run')).toHaveLength(3);
    expect(el.querySelector('select')).toBeNull();
  });

  it('draws plainly in the plain look', () => {
    settings.set({ look: 'plain' });
    const el = draw(verdictBadge('failed'));
    expect(el.querySelector('md-icon')).toBeNull();
    expect(el.textContent).toContain('Failed');
  });
});
