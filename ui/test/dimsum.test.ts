import { describe, expect, it } from 'vitest';
import { readDish } from '../src/dimsum';

describe('readDish', () => {
  it('reads both names from a catalogue entry', () => {
    expect(readDish({ name: { en: 'Classic Har Gow', zhHant: '蝦餃' }, image: { path: 'images/x.png' } })).toEqual({ en: 'Classic Har Gow', yue: '蝦餃', image: undefined });
  });
  it('gives nothing, never an object, for an entry without a name', () => {
    expect(readDish({ name: {} })).toBeNull();
    expect(readDish(undefined)).toBeNull();
  });
});
