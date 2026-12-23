// Faults found by auditing the Settings work: each test fails without its fix.
import { describe, it, expect, beforeEach } from 'vitest';
import { render, html } from 'lit';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { settings, defaults } from '../src/settings';
import { settingsView } from '../src/views/settings';
import { ITEMS, resetItem, isChanged } from '../src/views/settings-items';
import { nextStep, offerNext } from '../src/momentum';
import { applyTheme } from '../src/theme';
import { saveOwnProfile } from '../src/views/motion';
import { runBridge } from '../src/bridge';
import { tr, hasKey } from '../src/i18n';

const item = (id: string) => ITEMS.find((i) => i.id === id)!;
const css = (name: string) => readFileSync(join(__dirname, '..', 'src', 'styles', name), 'utf8');
const toasts = () => document.querySelector('.toast-host')?.textContent ?? '';

function page(section: string) {
  const el = document.createElement('div');
  document.body.append(el);
  const draw = () => render(settingsView([section], draw) as ReturnType<typeof html>, el);
  draw();
  return { el, draw };
}

beforeEach(() => {
  [...document.body.children].filter((c) => c.className !== 'toast-host').forEach((c) => c.remove());
  document.querySelector('.toast-host')?.replaceChildren();
  settings.set({ ...defaults });
});

describe('switches follow the stored value', () => {
  it('turns the dim sum switch back on after a click, since it cannot be turned off', () => {
    const { el } = page('surprise');
    const sw = el.querySelector('#setting-dimSum md-switch') as HTMLElement & { selected: boolean };
    sw.selected = false;
    sw.dispatchEvent(new Event('change'));
    expect(sw.selected).toBe(true);
  });
});

describe('undo', () => {
  it('shows the stored app name again, not the old draft', () => {
    const { el, draw } = page('name');
    const input = el.querySelector<HTMLInputElement>('#setting-appName input')!;
    input.value = 'My forge';
    input.dispatchEvent(new Event('input'));
    draw();
    el.querySelector<HTMLButtonElement>('#setting-appName .setting-undo button')!.click();
    draw();
    expect(input.value).toBe(defaults.displayName);
  });

  it('does not call the shine changed after it was switched off and on again', () => {
    item('shine').flip!.set(false);
    item('shine').flip!.set(true);
    expect(isChanged(item('shine'), settings.get())).toBe(false);
  });

  it('runs what a change runs, so undoing sample data reloads the pages', () => {
    let ran = 0;
    const demo = item('demo');
    const after = demo.after!;
    demo.after = () => { ran++; after(); };
    settings.set({ demo: true });
    resetItem(demo);
    demo.after = after;
    expect(ran).toBe(1);
  });

  it('can bring removed schedules back', () => {
    settings.set({ schedules: [{ id: 'a', key: 'theme', value: 'dark', from: '19:00', to: '07:00', days: [], enabled: true }] });
    const { el } = page('schedules');
    el.querySelector<HTMLButtonElement>('#setting-schedules .setting-undo button')!.click();
    expect(settings.get().schedules).toHaveLength(0);
    document.querySelector<HTMLButtonElement>('.toast-action')!.click();
    expect(settings.get().schedules).toHaveLength(1);
  });
});

describe('search sits in the page header', () => {
  it('is drawn with the title, as the board draws it', () => {
    expect(page('connection').el.querySelector('.page-header .settings-search')).toBeTruthy();
  });
});

describe('momentum offers the next step', () => {
  it('has a step in both languages for each action it knows', () => {
    for (const op of ['git-stage', 'git-commit', 'git-push', 'seed', 'clone', 'node-start', 'issue-open']) {
      const next = nextStep({ op, rid: 'rad:zX' })!;
      expect(next.href.startsWith('#/'), op).toBe(true);
      expect(hasKey(next.key), op).toBe(true);
      expect(tr(next.key, 'yue')).not.toBe(tr(next.key, 'en'));
    }
    expect(nextStep({ op: 'status' })).toBeNull();
  });

  it('speaks only when the person switched it on', () => {
    offerNext({ op: 'git-commit' });
    expect(toasts()).not.toContain('Next:');
    settings.set({ adhd: { ...defaults.adhd, momentum: true } });
    offerNext({ op: 'git-commit' });
    expect(toasts()).toContain('Next: push your commits');
  });

  it('follows a successful action', async () => {
    settings.set({ demo: true, adhd: { ...defaults.adhd, momentum: true } });
    const r = await runBridge({ op: 'seed', rid: 'rad:zX' });
    expect(toasts().includes('Next: open the repository')).toBe(r.ok);
  });
});

describe('motion choices beat the system only when asked', () => {
  it('leaves full motion alone under a system that asks for less', () => {
    for (const name of ['app.css', 'modern.css']) {
      const rule = css(name).split('\n').find((l) => l.startsWith('@media (prefers-reduced-motion: reduce)'))!;
      expect(rule, name).toContain(':not([data-motion="full"])');
    }
    expect(css('app.css')).toContain('animation-delay: 0s !important');
  });
});

describe('no row says the same thing twice', () => {
  it.each(['time', 'school'])('%s', (section) => {
    const text = page(section).el.querySelector('.settings-panel')!.textContent!;
    for (const key of ['set.zone.help', 'set.school.help']) expect(text.split(tr(key, 'en')).length - 1, key).toBeLessThan(2);
  });
});

describe('searching settings', () => {
  const type = (el: Element, value: string) => {
    const field = el.querySelector<HTMLInputElement>('.settings-search md-outlined-text-field, .settings-search input')!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
  };
  it('counts the matches, hides the section picker and offers to clear', () => {
    const { el, draw } = page('connection');
    type(el, 'dark');
    draw();
    expect(el.querySelector('.settings-count')?.textContent).toMatch(/\d/);
    expect(el.querySelector('.spick')).toBeNull();
    type(el, 'zzzz');
    draw();
    expect(el.querySelector('.settings-none')).toBeTruthy();
    el.querySelector<HTMLElement>('.settings-none md-text-button')!.click();
    draw();
    expect(el.querySelector('.spick')).toBeTruthy();
  });
});

describe('plain look', () => {
  it('still hides screen reader text and gives sheets a background', () => {
    const plain = readFileSync(join(__dirname, '..', 'public', 'plain.css'), 'utf8');
    expect(plain).toContain('.sr-only');
    expect(plain).toContain('.sheet, .result-screen { background: Canvas');
  });
});

describe('plain look choices', () => {
  it('still follows the chosen theme', () => {
    applyTheme({ ...defaults, look: 'plain', theme: 'dark' });
    expect(document.documentElement.style.colorScheme).toBe('dark');
    applyTheme(defaults);
  });
  it('says which rows only show in the modern look', () => {
    settings.set({ look: 'plain' });
    const { el } = page('appearance');
    for (const id of ['colour', 'density', 'shine']) expect(el.querySelector('#setting-' + id)!.textContent, id).toContain('shows in the modern look');
  });
});

describe('motion profile names', () => {
  it('cannot take the name the editor uses for hand changes', () => {
    expect(saveOwnProfile('custom')).toBe(false);
  });
});
