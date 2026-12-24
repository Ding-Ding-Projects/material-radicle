import { describe, expect, it } from 'vitest';
import { pictureUrl, readDish } from '../src/dimsum';

describe('readDish', () => {
  it('reads both names from a catalogue entry', () => {
    expect(readDish({ name: { en: 'Classic Har Gow', zhHant: '蝦餃' }, image: { path: 'images/hk-dish-0001-classic-har-gow.png' } })).toEqual({ en: 'Classic Har Gow', yue: '蝦餃', image: 'https://github.com/Ding-Ding-Projects/dim-sum-photos/releases/download/catalog-v1/hk-dish-0001-classic-har-gow.png' });
  });
  it('finds the right release on both sides of each split', () => {
    const at = (n: string) => pictureUrl(`images/hk-dish-${n}-x.png`)?.split('/').at(-2);
    expect([at('0995'), at('0996'), at('1985'), at('1986')]).toEqual(['catalog-v1', 'catalog-v1-part-002', 'catalog-v1-part-002', 'catalog-v1-part-003']);
  });
  it('refuses a path that is not a catalogue picture', () => {
    expect(pictureUrl('https://example.org/hk-dish-0001-x.png')).toBeUndefined();
    expect(pictureUrl('images/../hk-dish-0001-x.png')).toBeUndefined();
  });
  it('gives nothing, never an object, for an entry without a name', () => {
    expect(readDish({ name: {} })).toBeNull();
    expect(readDish(undefined)).toBeNull();
  });
});
