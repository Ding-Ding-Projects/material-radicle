// The personalisation features: each one is reachable, stores what it should and refuses bad input.
import { describe, it, expect, beforeEach } from 'vitest';
import { render } from 'lit';
import { PAGES } from '../src/pages';
import { settings } from '../src/settings';
import { appearanceView, locksView } from '../src/personal/pages';
import { elementMenu, applyAppearance } from '../src/personal/install';
import { appearance, cleanRule } from '../src/personal/appearance';
import { lockStore, createLock, tryUnlock, locks, removeLock } from '../src/personal/locks';
import { logoStore } from '../src/personal/logo';
import { detectDisabled, showCard } from '../src/personal/drumroll';
import { parseColor, toHex } from '../src/personal/color';
import { totp, parseOtpauth } from '../src/personal/totp';
import { collapsible, collapsed } from '../src/personal/collapse';
import { linesFor } from '../src/personal/narrator';
import { createLadder } from '../../server/src/ladder.mjs';

beforeEach(() => { localStorage.clear(); settings.reset(); lockStore.reset(); appearance.reset(); logoStore.reset(); collapsed.reset(); document.body.innerHTML = ''; });
const mount = (view: unknown) => { const el = document.createElement('div'); document.body.append(el); render(view as never, el); return el; };

describe('personalisation', () => {
  it('has a page for each feature that owns one', () => {
    const ids = PAGES.map((p) => p.id);
    for (const id of ['appearance', 'locks', 'tickets', 'authenticator']) expect(ids).toContain(id);
  });

  it('offers to restyle or lock whatever was right-clicked', () => {
    const el = mount(appearanceView(() => {}));
    expect(el.textContent).toContain('App mark');
    expect(elementMenu(el.querySelector('button')!).map((i) => i.label)).toEqual(['Edit appearance…', 'Lock…']);
    expect(mount(locksView(() => {})).textContent).toContain('It is not security');
  });

  it('writes an edited element into the style sheet, and nothing in the plain look', () => {
    const rule = cleanRule({ selector: 'main .card', page: 'home', name: 'card', values: { default: { size: '20' } }, layers: [] })!;
    appearance.set({ rules: [rule], presets: [] });
    applyAppearance();
    expect(document.getElementById('user-look')!.textContent).toContain('font-size: 20px');
    settings.set({ look: 'plain' });
    applyAppearance();
    expect(document.getElementById('user-look')!.textContent).toBe('');
  });

  it('keeps a lock shut for a wrong PIN and only removes it once open', async () => {
    const lock = (await createLock({ selector: '#x', page: 'home', name: 'x', kind: 'element' }, 'pin', { pin: '2580' }, 'close'))!;
    expect(await removeLock(lock.id)).toBe(false);
    expect(await tryUnlock(lock, { pin: '0000' })).toBe('wrong');
    expect(await tryUnlock(lock, { pin: '2580' })).toBe('open');
    expect(await removeLock(lock.id)).toBe(true);
    expect(locks()).toHaveLength(0);
  });

  it('refuses a mark that is not a picture kept inside the app', () => {
    logoStore.set({ src: 'https://example.org/logo.png' });
    expect(logoStore.get().src).toBe('');
  });

  it('knows the Actions-off answer from other failures', () => {
    expect(detectDisabled('HTTP 422: Actions has been disabled for this user.')?.scope).toBe('user');
    expect(detectDisabled('HTTP 422: Unexpected inputs provided')).toBeNull();
  });

  it('names the account on the card after the drum', () => {
    showCard(detectDisabled('HTTP 422: Actions has been disabled for this user.')!, false);
    expect(document.body.textContent).toContain('GitHub Actions is turned off for');
    expect(document.body.textContent).toContain('Account unverified');
  });

  it('translates colours and computes one-time codes', async () => {
    expect(toHex(parseColor('rebeccapurple')!.color)).toBe('#663399');
    const o = parseOtpauth('otpauth://totp/Demo:me?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&digits=8')!;
    expect(await totp(o.secret, 59_000, o)).toBe('94287082'); // RFC 6238 test value
  });

  it('starts filters folded and still says what is filtering', () => {
    const el = mount(collapsible('t', 'Filters', [{ label: 'Pinned', clear: () => {} }], () => document.createTextNode('inside') as never, () => {}));
    expect(el.querySelector('.collapsible-toggle')!.getAttribute('aria-expanded')).toBe('false');
    expect(el.textContent).toContain('Pinned');
    expect(el.textContent).not.toContain('inside');
  });

  it('speaks English then Cantonese when both are chosen', () => {
    expect(linesFor('Saved · 儲低咗', 'info', 'both').map((l) => [l.lang, l.text])).toEqual([['en', 'Saved'], ['yue', '儲低咗']]);
  });

  it('gives a sign-in wait a game that signs nobody in', () => {
    const c = createLadder().start('a', { school: true });
    expect(['sums', 'mole', 'clock']).toContain(c.level);
    expect(JSON.stringify(c)).not.toContain('session');
  });
});
