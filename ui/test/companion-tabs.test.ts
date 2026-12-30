// The deploy app's row of tabs: what it opens, what stays closed, and what a gone instance leaves.
import { beforeEach, describe, expect, it } from 'vitest';
import { settings } from '../src/settings';
import { closeTab, keepTabs, reopenTab, tabItems, tabKeys } from '../src/companion/tabs';

let here = 'home', things = ['instance/a', 'instance/b'];
const pages = ['instances', 'home', 'settings'];
const host = { pages: () => pages, title: (k: string) => k, exists: (k: string) => pages.includes(k) || things.includes(k), current: () => here, open: (k: string) => { here = k; } };
const draw = () => keepTabs(host);
const open = () => settings.get().openTabs;

beforeEach(() => { here = 'home'; things = ['instance/a', 'instance/b']; settings.set({ openTabs: [], pinnedTabs: [], closedTabs: [], everOffered: [] }); draw(); });

describe('tabs of the deploy app', () => {
  it('opens every page once, and one for each instance looked at', () => {
    expect(open()).toEqual(pages);
    here = 'instance/a'; draw();
    expect(open()).toEqual([...pages, 'instance/a']);
  });
  it('keeps a closed tab closed, moves to its neighbour, and brings it back', () => {
    closeTab('home'); draw();
    expect(open()).toEqual(['instances', 'settings']);
    expect(here).toBe('instances');
    reopenTab(); draw();
    expect(here).toBe('home');
    expect(open()).toContain('home');
  });
  it('drops the tab of an instance that is gone, and never reopens it', () => {
    here = 'instance/a'; draw(); here = 'instance/b'; draw(); closeTab('instance/a');
    things = []; here = 'home'; draw();
    expect(open()).toEqual(pages);
    reopenTab(); draw();
    expect(open()).toEqual(pages);
  });
  it('keeps pinned tabs first and never closes them, nor the last one', () => {
    tabItems('settings')[0].run!();
    expect(open()[0]).toBe('settings');
    closeTab('settings');
    tabItems('settings').find((i) => i.label === 'Close other tabs')!.run!();
    draw();
    expect(open()).toEqual(['settings']);
    expect(here).toBe('settings');
    tabItems('settings')[0].run!(); closeTab('settings');
    expect(open()).toEqual(['settings']);
  });
  it('moves and closes from the keyboard', () => {
    expect(tabKeys(new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, shiftKey: true }))).toBe(true);
    expect(open()).toEqual(['instances', 'settings', 'home']);
    expect(tabKeys(new KeyboardEvent('keydown', { key: 'w', ctrlKey: true }))).toBe(true);
    expect(open()).toEqual(['instances', 'settings']);
    expect(tabKeys(new KeyboardEvent('keydown', { key: 'x' }))).toBe(false);
  });
});
