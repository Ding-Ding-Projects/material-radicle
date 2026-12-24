// Encrypted storage: the strength meter, the pages with sample data, and every way to reach them.
import { describe, it, expect, beforeEach } from 'vitest';
import { render } from 'lit';
import { PAGES } from '../src/pages';
import { settings } from '../src/settings';
import { buildCommands } from '../src/commands';
import { destinations } from '../src/catalog';
import { ITEMS } from '../src/views/settings-items';
import { hasKey } from '../src/i18n';
import { strength, guessTime, MIN_SCORE } from '../src/views/storage/strength';
import { storageView, meter, resetStorageView } from '../src/views/storage/view';
import { refreshStorage, bytes } from '../src/views/storage/state';
import { STORAGE_COPY } from '../src/i18n-storage';

const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 10)); };
const mount = (view: unknown) => { const el = document.createElement('div'); document.body.append(el); render(view as never, el); return el; };
const say = (en: string) => en;

beforeEach(() => { localStorage.clear(); settings.reset(); settings.set({ demo: true, onboarded: true }); document.body.innerHTML = ''; resetStorageView(); });

describe('the password strength meter', () => {
  it('rates easy passwords low and long mixed ones as unbreakable', () => {
    expect(strength('').score).toBe(0);
    expect(strength('password').score).toBe(1);
    expect(strength('12345678').score).toBe(1);
    expect(strength('aaaaaaaaaaaaaaaa').score).toBeLessThan(MIN_SCORE);
    expect(strength('abcdefgh123').score).toBeLessThan(3);
    expect(strength('Tr0ub4dor & horse battery').score).toBe(4);
    expect(strength('correct horse battery staple').score).toBeGreaterThanOrEqual(3);
  });

  it('says how long guessing takes, in words', () => {
    expect(guessTime(0.1, say)).toMatch(/under a second/);
    expect(guessTime(7200, say)).toMatch(/About 2 hours/);
    expect(guessTime(1e30, say)).toMatch(/age of the universe/);
  });

  it('draws the colour, a face and the word, and is a meter for screen readers', () => {
    const el = mount(meter('Tr0ub4dor & horse battery'));
    const bar = el.querySelector('[role="meter"]')!;
    expect(bar.getAttribute('aria-valuenow')).toBe('4');
    expect(el.textContent).toContain('Unbreakable');
    expect(el.textContent).toContain('🦾');
    settings.set({ look: 'plain' });
    const flat = mount(meter('password'));
    expect(flat.textContent).toContain('Very weak');
    expect(flat.textContent).not.toContain('😱');
  });
});

describe('the storage pages', () => {
  it('shows the disks, a disk with its parts, the new disk form and the host upload page', async () => {
    const update = () => {};
    storageView([], update);
    await settle();
    await refreshStorage();
    expect(mount(storageView([], update)).textContent).toContain('demo-photos');
    const disk = mount(storageView(['demo-photos'], update));
    await settle();
    render(storageView(['demo-photos'], update) as never, disk);
    expect(disk.textContent).toContain('Not mounted as a drive');
    expect(disk.textContent).toContain('beach.jpg');
    const form = mount(storageView(['new'], update));
    expect(form.querySelectorAll('input[type="password"], md-outlined-text-field[type="password"]').length).toBe(2);
    expect(form.querySelector('[data-no-draft]')).toBeTruthy();
    expect(form.querySelector('select')).toBeNull();
    expect(form.querySelector('mr-select')).toBeTruthy();
    expect(form.textContent).toContain('Material File Encryptor');
    const up = mount(storageView(['upload'], update));
    expect(up.textContent).toContain('demo-launch-video-4k.mp4');
    expect(up.textContent).toContain('500 MB');
  });

  it('works in the plain look with stock controls', async () => {
    settings.set({ look: 'plain' });
    await refreshStorage();
    const el = mount(storageView(['new'], () => {}));
    expect(el.querySelectorAll('input[type="password"]').length).toBe(2);
    expect(el.querySelector('md-outlined-text-field')).toBeNull();
    expect(el.querySelector('mr-select')!.hasAttribute('plain')).toBe(true);
  });

  it('can be reached from navigation, the palette, the new tab list and settings search', () => {
    expect(PAGES.map((p) => p.id)).toContain('storage');
    expect(buildCommands([]).some((c) => c.id === 'page:storage')).toBe(true);
    expect(destinations([]).some((d) => d.href === '#/storage')).toBe(true);
    for (const id of ['storage-open', 'storage-upload', 'storage-lock-all']) expect(ITEMS.some((i) => i.id === id), id).toBe(true);
    for (const [key, [en, yue]] of Object.entries(STORAGE_COPY)) { expect(hasKey(key)).toBe(true); expect(en && yue, key).toBeTruthy(); }
  });

  it('writes sizes for people', () => {
    expect(bytes(480 * 1024 * 1024)).toBe('480 MB');
    expect(bytes(1536)).toBe('1.5 KB');
  });
});
