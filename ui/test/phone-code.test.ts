import { expect, test } from 'vitest';
import { qr } from '../src/personal/qr';
import { readQr } from '../src/personal/authenticator';

test('the code of a host reads back as its address', () => {
  for (const address of ['http://192.168.1.20:8080', 'https://radicle.example.org', 'https://a-rather-long-name-for-a-host.home.example.org:18443']) {
    const cells = qr(address), k = 6, edge = 4, size = (cells.length + 2 * edge) * k;
    const px = new Uint8ClampedArray(size * size * 4).fill(255);
    cells.forEach((row, y) => row.forEach((on, x) => { if (on) for (let i = 0; i < k * k; i++) { const at = (((y + edge) * k + Math.floor(i / k)) * size + (x + edge) * k + (i % k)) * 4; px[at] = px[at + 1] = px[at + 2] = 0; } }));
    expect(readQr(px, size, size)).toBe(address);
  }
});
