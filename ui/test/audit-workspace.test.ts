// @vitest-environment jsdom
// Faults found by the audit of the docked workspace: nothing is lost, and each panel keeps its own.
import { describe, it, expect, beforeEach } from 'vitest';
import { render, html } from 'lit';
import { beginStroke, moveStroke, endStroke, undo, openPicture, blankBoard, currentDrawing, resetDrawing } from '../src/views/draw';
import { PRESETS, applyPreset, presetBar } from '../src/presets';
import { tabKey, tabHref, closeOtherTabs } from '../src/tabs';
import { layoutKeys, toggleLock, saveLayout, syncDock } from '../src/dock';
import { parse, inRoute, viewHash } from '../src/router';
import { settings, defaults } from '../src/settings';

beforeEach(() => { resetDrawing(); settings.set({ ...defaults }); location.hash = '#/home'; });

const line = () => { beginStroke({ x: 10, y: 10 }); moveStroke({ x: 200, y: 10 }); endStroke(); };

describe('drawing is not lost', () => {
  it('gets the lines back after a blank board', () => {
    line();
    blankBoard();
    expect(currentDrawing().strokes).toHaveLength(0);
    undo();
    expect(currentDrawing().strokes).toHaveLength(1);
  });
  it('gets the lines back after a picture replaced them', async () => {
    line();
    // jsdom's Blob has no arrayBuffer().
    const file = { type: 'image/png', size: 4, arrayBuffer: async () => new Uint8Array([137, 80, 78, 71]).buffer } as unknown as Blob;
    expect(await openPicture(file)).toBe(true);
    expect(currentDrawing().strokes).toHaveLength(0);
    undo();
    expect(currentDrawing().strokes).toHaveLength(1);
    expect(currentDrawing().image).toBe('');
  });
  it('keeps a line that was still being drawn when another starts', () => {
    beginStroke({ x: 10, y: 10 });
    line();
    expect(currentDrawing().strokes).toHaveLength(2);
    undo();
    expect(currentDrawing().strokes).toHaveLength(1);
  });
});

describe('undo of a start point', () => {
  it('is offered only while the text is what the start point wrote', async () => {
    let text = { message: '' };
    const write = (v: Record<string, string>) => { text = v as typeof text; };
    await applyPreset('commit', PRESETS.commit[0], () => text, write);
    const offered = () => { const host = document.createElement('div'); render(presetBar('commit', () => text, write), host); return host.textContent!.includes('Undo'); };
    expect(offered()).toBe(true);
    text = { message: `${text.message}typed since` };
    expect(offered()).toBe(false);
    text = { message: '' }; // another working copy's empty form
    expect(offered()).toBe(false);
  });
});

describe('tabs', () => {
  it('keeps whose profile a tab shows, so the layout can be restored', () => {
    const key = tabKey(parse('#/user/did%3Akey%3Az6Mk'));
    expect(key).toBe('user/did:key:z6Mk');
    expect(parse(tabHref(key)).params).toEqual(['did:key:z6Mk']);
    expect(layoutKeys({ grid: {}, panels: { [key]: {} } })).toEqual([key]);
  });
  it('makes no tab of an address that names no page', () => {
    expect(tabKey(parse('#/no-such-page'))).toBe('home');
  });
  it('does not close a locked tab with the others', () => {
    settings.set({ openTabs: ['home', 'inbox', 'help'], pinnedTabs: [], closedTabs: [] });
    toggleLock('inbox');
    closeOtherTabs('home');
    expect(settings.get().openTabs).toEqual(['home', 'inbox']);
  });
  it('never drops an older saved layout to make room', () => {
    const saved = Array.from({ length: 20 }, (_, i) => ({ name: `n${i}`, layout: {}, at: i }));
    settings.set({ workspace: { ...defaults.workspace, saved } });
    saveLayout('one more');
    expect(settings.get().workspace.saved.map((s) => s.name)).toEqual(saved.map((s) => s.name));
  });
});

describe('a panel that is not in front', () => {
  it('reads its own address while it draws', () => {
    const inside = inRoute('#/repo/rad:x/blob/a.ts?L=3', () => [viewHash(), parse().name]);
    expect(inside).toEqual(['#/repo/rad:x/blob/a.ts?L=3', 'repo']);
    expect(viewHash()).toBe('#/home');
  });
});

describe('keyboard on the tab strip', () => {
  it('closes the focused tab with Delete, and not a locked one', () => {
    settings.set({ openTabs: ['home', 'inbox', 'help'], pinnedTabs: [], closedTabs: [] });
    toggleLock('help');
    const host = document.createElement('div');
    document.body.append(host);
    syncDock(host, () => html``, false);
    const press = (key: string) => host.querySelector(`.mr-tab[data-key="${key}"]`)!.closest('.dv-tab')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    press('inbox');
    press('help');
    expect(settings.get().openTabs).toEqual(['home', 'help']);
    host.remove();
  });
});
