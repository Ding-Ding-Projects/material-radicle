// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { travel, step, Journey } from '../src/motion/travel';
import { match, moving, glideMarks } from '../src/motion/list';
import { changeScreen, carriedTitle } from '../src/motion/screens';
import { reported } from '../src/motion/events';
import { configure, play, toTiming } from '../src/motion/play';
import { useAppMotion } from '../src/motion/setup';
import { timing } from '../src/motion/play';
import { rollDirection } from '../src/motion/numbers';
import { KINDS, shipped, motionVars, DEFAULT_MOTION } from '../src/motion-model';
import { settings } from '../src/settings';
import { allKeys } from '../src/i18n';
import { load, refresh, setRerender } from '../src/load';
import { render, html } from 'lit';

const journey = (patch: Partial<Journey>): Journey => ({ from: '#/repos', to: '#/repos', trail: ['#/repos'], fromTab: 'repos', toTab: 'repos', tabs: ['home', 'repos', 'git'], sections: [], row: false, reverses: false, ...patch });

describe('direction of travel', () => {
  it('slides the way the tab is', () => {
    expect(travel(journey({ to: '#/git', toTab: 'git' }))).toEqual({ way: 'slide', dir: 1 });
    expect(travel(journey({ to: '#/home', toTab: 'home' }))).toEqual({ way: 'slide', dir: -1 });
  });
  it('opens from a row and goes back into it', () => {
    expect(travel(journey({ to: '#/repo/rad:z1/source', toTab: 'repo/rad:z1', row: true })).way).toBe('open');
    expect(travel(journey({ from: '#/repo/rad:z1/source', to: '#/repos', trail: ['#/repos', '#/repo/rad:z1/source'], fromTab: 'repo/rad:z1', reverses: true })).way).toBe('back');
  });
  it('slides, not reverses, when the tab before last is chosen again', () => {
    expect(travel(journey({ from: '#/git', fromTab: 'git', to: '#/home', toTab: 'home', trail: ['#/home', '#/git'] }))).toEqual({ way: 'slide', dir: -1 });
    const sections = ['#/repo/a/source', '#/repo/a/issues'];
    expect(travel(journey({ from: sections[1], to: sections[0], trail: sections, sections, fromTab: 'repo/a', toTab: 'repo/a' }))).toEqual({ way: 'slide', dir: -1 });
  });
  it('slides between the sections of one page', () => {
    const sections = ['#/repo/a/source', '#/repo/a/issues'];
    const base = { fromTab: 'repo/a', toTab: 'repo/a', sections, trail: [] };
    expect(travel(journey({ ...base, from: sections[0], to: sections[1] }))).toEqual({ way: 'slide', dir: 1 });
    expect(travel(journey({ ...base, from: sections[1], to: sections[0] }))).toEqual({ way: 'slide', dir: -1 });
  });
  it('keeps a trail that shortens on the way back', () => {
    expect(step(['a', 'b'], 'c')).toEqual(['a', 'b', 'c']);
    expect(step(['a', 'b', 'c'], 'b')).toEqual(['a', 'b']);
  });
});

describe('list movement', () => {
  const at = (key: string, area = '') => ({ key, area });
  it('follows a row that moves between lists, and finds what came and went', () => {
    const r = match([at('file:a', 'unstaged'), at('file:b', 'unstaged')], [at('file:a', 'staged'), at('file:c', 'unstaged')]);
    expect(r.moved.map(([, b]) => b.key)).toEqual(['file:a']);
    expect(r.entered.map((x) => x.key)).toEqual(['file:c']);
    expect(r.left.map((x) => x.key)).toEqual(['file:b']);
  });
  it('keeps a partly staged file in its own list', () => {
    const r = match([at('f', 'staged'), at('f', 'unstaged')], [at('f', 'unstaged'), at('f', 'staged')]);
    expect(r.moved.every(([a, b]) => a.area === b.area)).toBe(true);
  });
  it('rolls up for more and down for fewer', () => {
    expect(rollDirection('2', '3')).toBe(1);
    expect(rollDirection('3', '2')).toBe(-1);
  });
  it('keeps the old answer on screen while asking again', async () => {
    let n = 0;
    const el = document.createElement('div');
    const draw = () => render(load('kept', async () => ++n, (v) => html`<p>${v}</p>`), el);
    setRerender(draw);
    draw();
    await new Promise((r) => setTimeout(r, 0));
    refresh('kept', true);
    expect(el.textContent).toBe('1');
    await new Promise((r) => setTimeout(r, 0));
    expect(el.textContent).toBe('2');
  });
});

function fake() {
  const running: { id: string; cancelled: boolean; cancel(): void }[] = [];
  const el = {
    getAnimations: () => running.filter((a) => !a.cancelled),
    animate: () => { const a = { id: '', cancelled: false, cancel() { this.cancelled = true; }, finished: Promise.resolve() }; running.push(a); return a; },
  } as unknown as Element;
  return { el, running };
}

describe('interruption and reduced motion', () => {
  afterEach(() => settings.set({ reducedMotion: 'system', adhd: { ...settings.get().adhd, lowStimulation: false }, motion: { ...settings.get().motion, on: true, kinds: {} } }));
  it('lets a second movement take over from the first', () => {
    configure((k) => toTiming(shipped(k)));
    const { el, running } = fake();
    play(el, 'glide', []);
    play(el, 'glide', []);
    expect(running.map((a) => a.cancelled)).toEqual([true, false]);
  });
  it('moves nothing under reduced motion, Low stimulation, the motion switch or a kind switched off', () => {
    useAppMotion();
    expect(timing('glide')).not.toBeNull();
    const off = [
      () => settings.set({ reducedMotion: 'on' }),
      () => settings.set({ adhd: { ...settings.get().adhd, lowStimulation: true } }),
      () => settings.set({ motion: { ...settings.get().motion, on: false } }),
      () => settings.set({ motion: { ...settings.get().motion, kinds: { glide: { ...shipped('glide'), on: false } } } }),
    ];
    for (const change of off) {
      change();
      expect(timing('glide')).toBeNull();
      const { el, running } = fake();
      let done = false;
      expect(play(el, 'glide', [], { done: () => { done = true; } })).toBeNull();
      expect(running.length).toBe(0);
      expect(done).toBe(true);
      settings.set({ reducedMotion: 'system', adhd: { ...settings.get().adhd, lowStimulation: false }, motion: { ...settings.get().motion, on: true, kinds: {} } });
    }
  });
});

describe('every movement has a kind', () => {
  const root = join(__dirname, '..', '..');
  const sheets = [...readdirSync(join(root, 'ui/src/styles')).filter((f) => f.endsWith('.css') && f !== 'dockview.css').map((f) => `ui/src/styles/${f}`), 'deployer/ui/styles.css'];
  // Holding a button to confirm is a two second timer the person watches, not a decoration.
  const exempt = /background-size 2s linear/;

  it('takes every stylesheet duration from a kind in motion-model.ts', () => {
    const bad: string[] = [];
    for (const file of sheets) {
      const css = readFileSync(join(root, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const [decl, value] of css.matchAll(/(?<![-\w])(?:animation|transition)\s*:\s*([^;}]+)/g)) {
        if (/^none|^\.01ms/.test(value) || exempt.test(value)) continue;
        const kinds = [...value.matchAll(/--m-([a-z]+)-dur/g)].map((m) => m[1]);
        const preview = value.includes('var(--d,');
        if (!preview && (!kinds.length || kinds.some((k) => !(KINDS as readonly string[]).includes(k)))) bad.push(`${file}: ${decl}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('stills every stylesheet movement when its kind is switched off', () => {
    const all = sheets.filter((f) => f.startsWith('ui/')).map((f) => readFileSync(join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');
    const rules = [...all.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
    const stilled = rules.filter(([, sel]) => sel.includes('data-m-off')).map(([, sel]) => sel);
    const bad: string[] = [];
    for (const [, sel, body] of rules) {
      // The pictures between two screens are never started for a kind that is off.
      if (sel.includes('view-transition')) continue;
      for (const [, kind] of body.matchAll(/(?:animation|transition)\s*:[^;]*?--m-([a-z]+)-dur/g)) {
        const last = sel.trim().split(/[\s>]+/).pop()!.replace(/[):]+.*$/, '').match(/\.?[\w-]+/)![0];
        if (!stilled.some((s) => s.includes(`data-m-off~="${kind}"`) && s.includes(last))) bad.push(`${kind}: ${sel.trim()}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('gives each kind a name in both languages and a preview', () => {
    const css = readFileSync(join(root, 'ui/src/styles/modern.css'), 'utf8');
    for (const k of KINDS) {
      expect(allKeys).toContain(`motion.kind.${k}`);
      expect(css).toContain(`.demo-${k}`);
    }
  });
});

describe('one change of address overtaking another', () => {
  afterEach(() => { delete (document as any).startViewTransition; document.body.innerHTML = ''; });
  it('lets only the newest one draw and keeps its names', async () => {
    configure((k) => toTiming(shipped(k)));
    const page = document.createElement('div');
    page.innerHTML = '<div><h1 data-hero>Repositories</h1><a href="#/b"><h2>Row</h2></a><a href="#/c"><h2>Other</h2></a></div>';
    document.body.append(page);
    const queued: (() => Promise<void>)[] = [];
    let skipped = 0;
    (document as any).startViewTransition = (cb: () => Promise<void>) => {
      let end!: () => void;
      const finished = new Promise<void>((r) => (end = r));
      queued.push(async () => { await cb(); end(); });
      return { finished, ready: Promise.resolve(), skipTransition: () => { skipped++; } };
    };
    const drawn: string[] = [];
    const go = (to: string) => changeScreen('#/a', to, { page: () => page, tabs: { from: 'a', to: 'a', order: ['a'] }, render: () => drawn.push(to) });
    go('#/a/one');
    go('#/a/one/two');
    expect(skipped).toBe(1);
    await queued[0]();
    expect(drawn).toEqual([]);
    expect(document.documentElement.dataset.travel).toBe('open');
    await queued[1]();
    expect(drawn).toEqual(['#/a/one/two']);
    await new Promise((r) => setTimeout(r, 0));
    expect(document.documentElement.dataset.travel).toBeUndefined();
  });
  it('carries the pressed words only to the page they were pressed for', () => {
    location.hash = '#/elsewhere';
    expect(carriedTitle()).toBe('');
  });
});

describe('rows and marks', () => {
  afterEach(() => { document.body.innerHTML = ''; });
  it('ends a glide before measuring where the row now belongs', () => {
    configure((k) => toTiming(shipped(k)));
    const root = document.createElement('div');
    root.innerHTML = '<ul><li data-m="a:1">one</li></ul>';
    const li = root.querySelector('li')!;
    const calls: string[] = [];
    li.animate = (() => ({ id: '', cancel: () => calls.push('cancel'), finished: new Promise(() => {}), playState: 'running' })) as never;
    play(li, 'glide', []);
    li.getBoundingClientRect = () => { calls.push('measure'); return { left: 0, top: 0, width: 10, height: 10, bottom: 10 } as DOMRect; };
    moving(root, () => {});
    expect(calls.indexOf('cancel')).toBeGreaterThan(0);
    expect(calls.lastIndexOf('measure')).toBeGreaterThan(calls.indexOf('cancel'));
  });
  it('glides a tab mark that had already moved before the draw', () => {
    configure((k) => toTiming(shipped(k)));
    const root = document.createElement('div');
    root.innerHTML = '<nav class="sub-tabs"><a class="active">one</a><a>two</a></nav>';
    const [one, two] = root.querySelectorAll('a');
    const at = (left: number) => () => ({ left, top: 0, width: 40 } as DOMRect);
    root.querySelector('nav')!.getBoundingClientRect = at(0);
    one.getBoundingClientRect = at(0);
    two.getBoundingClientRect = at(50);
    let moved = '';
    two.animate = ((frames: Keyframe[]) => { moved = String(frames[0].transform); return { id: '', cancel() {}, finished: Promise.resolve() }; }) as never;
    glideMarks(root);
    one.className = '';
    two.className = 'active';
    glideMarks(root);
    expect(moved).toContain('translate(-50px, 0px)');
  });
});

describe('nothing is shown travelling unless something happened', () => {
  afterEach(() => { document.body.innerHTML = ''; });
  it('needs the host to say the exchange changed something', () => {
    configure((k) => toTiming(shipped(k)));
    reported('git-push', true, false);
    reported('sync', true);
    reported('node-start', true, false);
    expect(document.querySelector('.mr-travel, .mr-moment')).toBeNull();
    reported('git-push', true, true);
    // It rests at the far end, not back where it left from.
    expect(document.querySelector<HTMLElement>('.mr-travel b')!.style.transform).toBe('translateX(108px)');
    reported('node-start', false);
    expect(document.querySelector('.mr-moment.is-failed')).not.toBeNull();
  });
});
