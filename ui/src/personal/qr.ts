// Draws a QR code in this process, with no service. Byte mode, error level L, versions 1 to 9.
const DATA = [0, 19, 34, 55, 80, 108, 136, 156, 194, 232], ECC = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30], BLOCKS = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2];
const EXP: number[] = [], LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x << 1 ^ (x & 128 ? 0x11d : 0); }
const mul = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function parity(data: number[], n: number) {
  let g = [1];
  for (let i = 0; i < n; i++) { const next: number[] = Array(g.length + 1).fill(0); g.forEach((c: number, j: number) => { next[j] ^= c; next[j + 1] ^= mul(c, EXP[i]); }); g = next; }
  const r = [...data, ...Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const c = r[i]; if (c) g.forEach((x: number, j: number) => { r[i + j] ^= mul(x, c); }); }
  return r.slice(data.length);
}

/** Returns rows of true (dark) and false. */
export function qr(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)];
  const v = DATA.findIndex((d, i) => i && bytes.length <= d - 2);
  if (v < 1) throw new Error(`Too long for this code: ${bytes.length} bytes`);
  const bits: number[] = [];
  const put = (x: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push(x >> i & 1); };
  put(4, 4); put(bytes.length, 8); bytes.forEach((b) => put(b, 8)); put(0, Math.min(4, DATA[v] * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const words: number[] = []; for (let i = 0; i < bits.length; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let i = 0; words.length < DATA[v]; i++) words.push(i % 2 ? 0x11 : 0xec);
  const per = DATA[v] / BLOCKS[v];
  const blocks = Array.from({ length: BLOCKS[v] }, (_, i) => words.slice(i * per, (i + 1) * per));
  const ecc = blocks.map((b) => parity(b, ECC[v]));
  const all: number[] = [];
  for (let i = 0; i < per; i++) blocks.forEach((b) => all.push(b[i]));
  for (let i = 0; i < ECC[v]; i++) ecc.forEach((b) => all.push(b[i]));

  const n = 17 + 4 * v;
  const m = Array.from({ length: n }, () => Array(n).fill(false)), fixed = m.map((r) => [...r]);
  const set = (y: number, x: number, d: number | boolean) => { if (y >= 0 && x >= 0 && y < n && x < n) { m[y][x] = !!d; fixed[y][x] = true; } };
  for (const [cy, cx] of [[3, 3], [3, n - 4], [n - 4, 3]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const k = Math.max(Math.abs(y), Math.abs(x)); set(cy + y, cx + x, k !== 2 && k !== 4); }
  if (v > 1) {
    const at = v < 7 ? [6, n - 7] : [6, (n - 1) / 2, n - 7];
    for (const cy of at) for (const cx of at) if (!fixed[cy][cx]) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cy + y, cx + x, Math.max(Math.abs(y), Math.abs(x)) !== 1);
  }
  for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const format = (mask: number) => {
    let d = (1 << 3 | mask) << 10; for (let i = 14; i >= 10; i--) if (d >> i & 1) d ^= 0x537 << i - 10;
    const f = ((1 << 3 | mask) << 10 | d) ^ 0x5412, b = (i: number) => f >> i & 1;
    for (let i = 0; i <= 5; i++) set(i, 8, b(i));
    set(7, 8, b(6)); set(8, 8, b(7)); set(8, 7, b(8));
    for (let i = 9; i < 15; i++) set(8, 14 - i, b(i));
    for (let i = 0; i < 8; i++) set(8, n - 1 - i, b(i));
    for (let i = 8; i < 15; i++) set(n - 15 + i, 8, b(i));
    set(n - 8, 8, true);
  };
  format(0);
  if (v >= 7) { let d = v << 12; for (let i = 17; i >= 12; i--) if (d >> i & 1) d ^= 0x1f25 << i - 12; const f = v << 12 | d; for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, b = Math.floor(i / 3); set(a, b, f >> i & 1); set(b, a, f >> i & 1); } }
  let i = 0;
  for (let right = n - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let k = 0; k < n; k++) for (const x of [right, right - 1]) { const up = (right + 1 & 2) === 0, y = up ? n - 1 - k : k; if (!fixed[y][x]) { m[y][x] = !!(i < all.length * 8 && all[i >> 3] >> 7 - (i & 7) & 1); i++; } }
  }
  const MASK: ((y: number, x: number) => number)[] = [(y, x) => (y + x) % 2, (y) => y % 2, (y, x) => x % 3, (y, x) => (y + x) % 3, (y, x) => ((y >> 1) + Math.floor(x / 3)) % 2, (y, x) => y * x % 2 + y * x % 3, (y, x) => (y * x % 2 + y * x % 3) % 2, (y, x) => ((y + x) % 2 + y * x % 3) % 2];
  const flip = (k: number) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASK[k](y, x) === 0) m[y][x] = !m[y][x]; };
  const score = () => {
    let s = 0, dark = 0;
    const lines = [...m, ...m.map((_, x) => m.map((r) => r[x]))];
    for (const l of lines) { let run = 1; for (let q = 1; q <= n; q++) { if (q < n && l[q] === l[q - 1]) run++; else { if (run >= 5) s += run - 2; run = 1; } } const t = l.map(Number).join(''); for (let q = 0; q + 11 <= n; q++) if (['10111010000', '00001011101'].includes(t.slice(q, q + 11))) s += 40; }
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) if (m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) s += 3;
    m.forEach((r) => r.forEach((c) => { dark += c; }));
    return s + Math.floor(Math.abs(dark / (n * n) * 20 - 10)) * 10;
  };
  const best = [0, 1, 2, 3, 4, 5, 6, 7].map((k): [number, number] => { format(k); flip(k); const s = score(); flip(k); return [s, k]; }).sort((a, b) => a[0] - b[0])[0][1];
  format(best); flip(best);
  return m;
}

/** The SVG path of the dark squares, with the four-square quiet zone. Always drawn dark on light. */
export function qrPath(text: string): { size: number; d: string } {
  const m = qr(text), n = m.length + 8;
  const d = m.flatMap((r, y) => r.map((c, x) => (c ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('');
  return { size: n, d };
}
