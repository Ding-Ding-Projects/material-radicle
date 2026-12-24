// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { travel, step, Journey } from '../src/motion/travel';
import { match } from '../src/motion/list';
import { configure, play, toTiming } from '../src/motion/play';
import { useAppMotion } from '../src/motion/setup';
import { timing } from '../src/motion/play';
import { rollDirection } from '../src/motion/numbers';
import { KINDS, shipped } from '../src/motion-model';
import { settings } from '../src/settings';
import { allKeys } from '../src/i18n';
import { load, refresh, setRerender } from '../src/load';
import { render, html } from 'lit';

const journey = (patch: Partial<Journey>): Journey => ({ from: '#/repos', to: '#/repos', trail: ['#/repos'], fromTab: 'repos', toTab: 'repos', tabs: ['home', 'repos', 'git'], sections: [], row: false, ...patch });

describe('direction of travel', () => {
  it('slides the way the tab is', () => {
    expect(travel(journey({ to: '#/git', toTab: 'git' }))).toEqual({ way: 'slide', dir: 1 });
    expect(travel(journey({ to: '#/home', toTab: 'home' }))).toEqual({ way: 'slide', dir: -1 });
  });
  it('opens from a row and goes back into it', () => {
    expect(travel(journey({ to: '#/repo/rad:z1/source', toTab: 'repo/rad:z1', row: true })).way).toBe('open');
    expect(travel(journey({ from: '#/repo/rad:z1/source', to: '#/repos', trail: ['#/repos', '#/repo/rad:z1/source'] })).way).toBe('back');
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

  it('gives each kind a name in both languages and a preview', () => {
    const css = readFileSync(join(root, 'ui/src/styles/modern.css'), 'utf8');
    for (const k of KINDS) {
      expect(allKeys).toContain(`motion.kind.${k}`);
      expect(css).toContain(`.demo-${k}`);
    }
  });
});
