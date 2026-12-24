import { describe, it, expect, beforeEach } from 'vitest';
import { openPalette } from '../src/palette';
import { settings, defaults } from '../src/settings';

beforeEach(() => settings.set({ ...defaults }));

describe('values changed where they are found', () => {
  it('puts the real control in a settings search result and saves through it', async () => {
    openPalette();
    const input = document.getElementById('palette-input') as HTMLInputElement;
    input.value = 'sound';
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await new Promise((r) => setTimeout(r, 50));
    const controls = [...document.querySelectorAll('.palette-control')];
    expect(controls.length).toBeGreaterThan(0);
    const box = controls.find((c) => c.textContent?.includes('Action sounds'))?.querySelector('md-switch') as any;
    expect(box).toBeTruthy();
    const before = settings.get().sounds;
    box.selected = !before;
    box.checked = !before;
    box.dispatchEvent(new Event('change', { bubbles: true }));
    expect(settings.get().sounds).toBe(!before);
    expect(document.getElementById('palette-input')).toBeTruthy();
  });
});
