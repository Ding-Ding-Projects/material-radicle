import { describe, expect, it } from 'vitest';
import { readLink } from '../src/views/explore';

describe('Radicle links', () => {
  it('reads a bare id with the first public server', () => {
    expect(readLink(' rad:z4DDi72FzGYjFgKERoYqxRGMq7h5X ')).toEqual({ server: 'https://iris.radicle.network', rid: 'rad:z4DDi72FzGYjFgKERoYqxRGMq7h5X' });
  });
  it('reads an explorer address with its server', () => {
    expect(readLink('https://oak.radicle.garden/nodes/seed.radicle.garden/rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5/tree/main')).toEqual({ server: 'https://seed.radicle.garden', rid: 'rad:z3gqcJUoA1n9HaHKufZs5FCSGazv5' });
  });
  it('refuses text with no id', () => {
    expect(readLink('https://example.org/')).toBeNull();
  });
});
