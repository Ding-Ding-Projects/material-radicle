// Ways the personalisation features could shut their owner out or give a secret away.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { settings } from '../src/settings';
import { lockStore, createLock, tryUnlock, waitFor, lockable, installLockGuard, MAX_WAIT_MS } from '../src/personal/locks';
import { selectorFor, pageOf, withoutPage, SAFE_SELECTOR } from '../src/personal/appearance';
import { onScreen } from '../src/personal/authenticator';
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

describe('pages side by side', () => {
  const panels = (order: string[]) => {
    document.body.innerHTML = `<div id="app"><main id="content">${order.map((p) => `<div><div class="dock-page" data-page="${p}"><div><button>${p}</button><i id="setting-x">${p}</i></div></div></div>`).join('')}</main></div>`;
    document.documentElement.dataset.page = 'home';
  };
  const button = (page: string) => document.querySelector<HTMLElement>(`.dock-page[data-page="${page}"] button`)!;

  it('finds the same element after its panel was moved', () => {
    panels(['home', 'git']);
    for (const target of [button('git'), document.querySelector('.dock-page[data-page="git"] #setting-x')!]) {
      const selector = selectorFor(target);
      expect(SAFE_SELECTOR.test(selector)).toBe(true);
      panels(['git', 'home']);
      expect(document.querySelectorAll(selector).length).toBe(1);
      expect(pageOf(document.querySelector(selector)!)).toBe('git');
      panels(['home', 'git']);
    }
    expect(withoutPage(selectorFor(document.querySelector('.dock-page[data-page="git"] #setting-x')!))).toBe('#setting-x');
  });

  it('keeps a lock in a panel that is not in front, and the way out open beside it', async () => {
    panels(['home', 'git', 'locks']);
    await createLock({ selector: selectorFor(button('git')), page: 'git', name: 'git', kind: 'element' }, 'pin', { pin: '1234' }, 'close');
    const stop = installLockGuard();
    const pressed: string[] = [];
    document.addEventListener('click', (e) => pressed.push((e.target as Element).textContent!));
    for (const p of ['home', 'git', 'locks']) button(p).click();
    expect(pressed).toEqual(['home', 'locks']);
    expect(lockable(button('locks'))).toBe(false);
    expect(lockable(document.querySelector('main')!)).toBe(false);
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

describe('the authenticator beside another page', () => {
  it('counts as on screen while its panel is drawn', () => {
    document.documentElement.dataset.page = 'home';
    expect(onScreen()).toBe(false);
    document.body.innerHTML = '<div class="dock-page" data-route="authenticator"></div>';
    expect(onScreen()).toBe(true);
  });
});
