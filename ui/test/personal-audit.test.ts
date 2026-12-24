// Ways the personalisation features could shut their owner out or give a secret away.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { settings } from '../src/settings';
import { lockStore, createLock, tryUnlock, waitFor, lockable, installLockGuard, MAX_WAIT_MS } from '../src/personal/locks';
import { selectorFor, pageOf, scoped } from '../src/personal/appearance';
import { elementMenu } from '../src/personal/install';
import { setVault, Vault } from '../src/personal/vault';
import { saveToken, tokenFor } from '../src/personal/schedule-sources';

beforeEach(() => { localStorage.clear(); settings.reset(); lockStore.reset(); document.body.innerHTML = ''; delete document.documentElement.dataset.page; });
afterEach(() => { setVault(null); vi.useRealTimers(); });

const shell = () => { document.body.innerHTML = '<div id="app"><div class="app"><nav><a>Home</a></nav><main id="content"><button>Do it</button></main></div></div>'; };

describe('locks cannot shut the owner out', () => {
  it('refuses to lock anything that holds the whole app', () => {
    shell();
    for (const sel of ['#app', '.app']) expect(lockable(document.querySelector(sel)!)).toBe(false);
    expect(lockable(document.body)).toBe(false);
    expect(lockable(document.querySelector('button')!)).toBe(true);
    expect(elementMenu(document.querySelector('#app')!).map((i) => i.label)).toEqual(['Edit appearance…']);
  });

  it('leaves the support and lock pages usable under a lock on every page', async () => {
    shell();
    await createLock({ selector: '#content', page: '*', name: 'page', kind: 'element' }, 'pin', { pin: '1234' }, 'close');
    const stop = installLockGuard();
    const pressed = vi.fn();
    document.querySelector('button')!.addEventListener('click', pressed);
    document.documentElement.dataset.page = 'home';
    document.querySelector('button')!.click();
    expect(pressed).not.toHaveBeenCalled();
    document.documentElement.dataset.page = 'tickets';
    document.querySelector('button')!.click();
    expect(pressed).toHaveBeenCalledTimes(1);
    stop();
    document.querySelectorAll('.float-panel').forEach((p) => p.remove());
  });

  it('never makes the wait after wrong tries longer than a quarter of an hour', async () => {
    const lock = (await createLock({ selector: '#x', page: '*', name: 'x', kind: 'element' }, 'pin', { pin: '1234' }, 'close'))!;
    lockStore.update((s) => ({ ...s, attempts: { [lock.id]: { count: 4, until: 0, strikes: 30 } } }));
    expect(await tryUnlock(lock, { pin: '0000' })).toBe('wait');
    expect(waitFor(lock.id)).toBeLessThanOrEqual(MAX_WAIT_MS / 1000);
  });
});

describe('docked panels', () => {
  it('names a thing by its page and place in the panel, wherever the panel is', () => {
    document.body.innerHTML = '<div id="app"><main><div class="dv-a"><div class="dock-page" data-route="repos/x"><div><button>Go</button></div></div></div></main></div>';
    const button = document.querySelector('button')!;
    expect(pageOf(button)).toBe('repos');
    const selector = selectorFor(button);
    expect(selector).toBe('.dock-page > div > button');
    expect(document.querySelector(scoped(selector, 'repos'))).toBe(button);
    expect(lockable(document.querySelector('main')!)).toBe(false);
    expect(lockable(document.querySelector('.dv-a')!)).toBe(false);
  });
});

describe('a lock in one panel', () => {
  it('stays shut while a support page is in front beside it', async () => {
    document.body.innerHTML = '<div id="app"><main><div class="dock-page" data-route="home"><div><button>Go</button></div></div><div class="dock-page" data-route="tickets"></div></main></div>';
    await createLock({ selector: '.dock-page > div > button', page: 'home', name: 'go', kind: 'element' }, 'pin', { pin: '1234' }, 'close');
    const stop = installLockGuard();
    const pressed = vi.fn();
    document.querySelector('button')!.addEventListener('click', pressed);
    document.documentElement.dataset.page = 'tickets';
    document.querySelector('button')!.click();
    expect(pressed).not.toHaveBeenCalled();
    stop();
    document.querySelectorAll('.float-panel').forEach((p) => p.remove());
  });
});

describe('secrets', () => {
  it('sends a saved token only to the address it was typed for', async () => {
    const kept = new Map<string, string>();
    setVault({ kind: 'os', put: async (id, s) => { kept.set(id, s); return true; }, get: async (id) => kept.get(id) ?? null, remove: async (id) => { kept.delete(id); } } as Vault);
    const rule = { id: 'r1', key: 'theme' as const, value: 'dark', from: '00:00', to: '00:00', days: [], enabled: true, source: 'ha' as const, url: 'http://homeassistant.local:8123', entity: 'switch.a' };
    expect(await saveToken(rule, 'abc')).toBe(true);
    expect(await tokenFor(rule)).toBe('abc');
    expect(await tokenFor({ ...rule, url: 'https://elsewhere.example' })).toBeUndefined();
  });
});
