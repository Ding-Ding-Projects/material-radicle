// The two-key confirmation: untouched, one key, both keys, part of the slider, all of it, and leaving.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { superConfirm } from '../src/ui';

const q = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const range = () => q<HTMLInputElement>('.sc-slide input');
const type = (v: string) => { const i = q<HTMLInputElement>('.sc-key input'); i.value = v; i.dispatchEvent(new Event('input')); };
const turn = () => q('.sc-turn').click();
const slide = (...to: number[]) => { for (const v of to) { range().value = String(v); range().dispatchEvent(new Event('input')); } };
const press = (kind: string) => range().dispatchEvent(new Event(kind));
const settle = (ms = 400) => new Promise((r) => setTimeout(r, ms));
const open = () => { const said = vi.fn(); void superConfirm('garden and its data', 'garden', 'Delete').then(said); return said; };

afterEach(async () => { q('.sc-exit')?.click(); await settle(); document.body.innerHTML = ''; });

describe('two-key confirmation', () => {
  it('keeps the slider locked until both keys are used, in either order', () => {
    open();
    expect(range().disabled).toBe(true);
    turn(); expect(range().disabled).toBe(true);
    type('gard'); expect(range().disabled).toBe(true);
    type('garden'); expect(range().disabled).toBe(false);
    turn(); expect(range().disabled).toBe(true);
  });
  it('acts only when the slider reaches the end', async () => {
    const said = open(); type('garden'); turn();
    press('pointerdown'); slide(30, 60, 80); press('pointerup');
    expect(range().value).toBe('0');
    await settle(); expect(said).not.toHaveBeenCalled();
    press('pointerdown'); slide(5, 80, 100);
    await settle(); expect(said).toHaveBeenCalledWith(true);
  });
  it('takes no jump to the end from one press, but does take the keyboard', async () => {
    const said = open(); type('garden'); turn();
    press('pointerdown'); slide(98, 100); press('pointerup');
    expect(range().value).toBe('0');
    await settle(); expect(said).not.toHaveBeenCalled();
    slide(50); expect(range().value).toBe('50'); slide(100);
    await settle(); expect(said).toHaveBeenCalledWith(true);
  });
  it('leaves by the emergency exit and by Escape, with nothing done', async () => {
    let said = open(); type('garden'); turn(); q('.sc-exit').click();
    await settle(); expect(said).toHaveBeenCalledWith(false);
    said = open();
    q('.super-confirm').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle(); expect(said).toHaveBeenCalledWith(false);
  });
});
