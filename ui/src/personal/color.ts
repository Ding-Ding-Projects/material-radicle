// Colour translation. Everything goes through sRGB with alpha; a value outside sRGB is reported, so
// nothing is changed without saying so.
export interface Rgb { r: number; g: number; b: number; a: number } // channels 0..1, may leave gamut
export interface Parsed { color: Rgb; space: string; clipped: boolean }

const NAMED = 'aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000000 blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 green 008000 greenyellow adff2f grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32'.split(' ');
export const NAMED_COLOURS: [string, string][] = Array.from({ length: NAMED.length / 2 }, (_, i) => [NAMED[i * 2], `#${NAMED[i * 2 + 1]}`]);

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lin = (v: number) => (Math.abs(v) <= 0.04045 ? v / 12.92 : Math.sign(v) * ((Math.abs(v) + 0.055) / 1.055) ** 2.4);
const gam = (v: number) => (Math.abs(v) <= 0.0031308 ? v * 12.92 : Math.sign(v) * (1.055 * Math.abs(v) ** (1 / 2.4) - 0.055));
const mat = (m: number[], a: number, b: number, c: number) => [m[0] * a + m[1] * b + m[2] * c, m[3] * a + m[4] * b + m[5] * c, m[6] * a + m[7] * b + m[8] * c];
const D50 = [0.96422, 1, 0.82521];
const RGB_XYZ50 = [0.4360747, 0.3850649, 0.1430804, 0.2225045, 0.7168786, 0.0606169, 0.0139322, 0.0971045, 0.7141733];
const XYZ50_RGB = [3.1338561, -1.6168667, -0.4906146, -0.9787684, 1.9161415, 0.033454, 0.0719453, -0.2289914, 1.4052427];

export function hsvToRgb(h: number, s: number, v: number, a = 1): Rgb {
  const f = (n: number) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return { r: f(5), g: f(3), b: f(1), a };
}
export function rgbToHsv({ r, g, b }: Rgb): [number, number, number] {
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}
function rgbToHsl(c: Rgb): [number, number, number] {
  const [h, , max] = rgbToHsv(c), min = Math.min(c.r, c.g, c.b), l = (max + min) / 2;
  return [h, max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1)), l];
}
function hslToRgb(h: number, s: number, l: number, a: number): Rgb {
  const v = l + s * Math.min(l, 1 - l);
  return hsvToRgb(h, v ? 2 * (1 - l / v) : 0, v, a);
}
function rgbToLab(c: Rgb): [number, number, number] {
  const xyz = mat(RGB_XYZ50, lin(c.r), lin(c.g), lin(c.b));
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const [x, y, z] = xyz.map((v, i) => f(v / D50[i]));
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
function labToRgb(L: number, A: number, B: number, a: number): Rgb {
  const fy = (L + 16) / 116, fx = fy + A / 500, fz = fy - B / 200;
  const inv = (f: number) => (f ** 3 > 216 / 24389 ? f ** 3 : (116 * f - 16) / (24389 / 27));
  const [r, g, b] = mat(XYZ50_RGB, inv(fx) * D50[0], (L > 8 ? fy ** 3 : L / (24389 / 27)) * D50[1], inv(fz) * D50[2]);
  return { r: gam(r), g: gam(g), b: gam(b), a };
}
function rgbToOklab(c: Rgb): [number, number, number] {
  const [l, m, s] = mat([0.4122214708, 0.5363325363, 0.0514459929, 0.2119034982, 0.6806995451, 0.1073969566, 0.0883024619, 0.2817188376, 0.6299787005], lin(c.r), lin(c.g), lin(c.b)).map(Math.cbrt);
  return mat([0.2104542553, 0.793617785, -0.0040720468, 1.9779984951, -2.428592205, 0.4505937099, 0.0259040371, 0.7827717662, -0.808675766], l, m, s) as [number, number, number];
}
function oklabToRgb(L: number, A: number, B: number, a: number): Rgb {
  const [l, m, s] = mat([1, 0.3963377774, 0.2158037573, 1, -0.1055613458, -0.0638541728, 1, -0.0894841775, -1.291485548], L, A, B).map((v) => v ** 3);
  const [r, g, b] = mat([4.0767416621, -3.3077115913, 0.2309699292, -1.2684380046, 2.6097574011, -0.3413193965, -0.0041960863, -0.7034186147, 1.707614701], l, m, s);
  return { r: gam(r), g: gam(g), b: gam(b), a };
}
const polar = (a: number, b: number): [number, number] => [Math.hypot(a, b), (Math.atan2(b, a) * 180 / Math.PI + 360) % 360];
const cart = (c: number, h: number): [number, number] => [c * Math.cos(h * Math.PI / 180), c * Math.sin(h * Math.PI / 180)];

export const inGamut = (c: Rgb) => [c.r, c.g, c.b].every((v) => v >= -0.0005 && v <= 1.0005);
export const clip = (c: Rgb): Rgb => ({ r: clamp01(c.r), g: clamp01(c.g), b: clamp01(c.b), a: clamp01(c.a) });
const hex2 = (v: number) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0');
export const toHex = (c: Rgb) => `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`;
export const toHex8 = (c: Rgb) => toHex(c) + hex2(c.a);

export function parseColor(input: string): Parsed | null {
  const s = input.trim().toLowerCase();
  if (!s || s.length > 100) return null;
  const done = (color: Rgb, space: string): Parsed => ({ color: clip(color), space, clipped: !inGamut(color) });
  const named = NAMED_COLOURS.find(([n]) => n === s);
  if (named) return { ...parseColor(named[1])!, space: 'Named' };
  let m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
  if (m) {
    const h = m[1].length < 6 ? [...m[1]].map((x) => x + x).join('') : m[1];
    const [r, g, b, a = 255] = h.match(/../g)!.map((x) => parseInt(x, 16));
    return done({ r: r / 255, g: g / 255, b: b / 255, a: a / 255 }, h.length === 8 ? 'HEX8' : 'HEX');
  }
  m = /^(rgba?|hsla?|hsv|hwb|lab|lch|oklab|oklch|cmyk|device-cmyk)\(([^()]*)\)$/.exec(s);
  if (!m) return null;
  const fn = m[1].replace(/a$/, '').replace('device-', '');
  const parts = m[2].split(/[\s,/]+/).filter(Boolean);
  const count = fn === 'cmyk' ? 4 : 3;
  if (parts.length < count || parts.length > count + 1) return null;
  if (!parts.every((p) => /^[+-]?(\d+\.?\d*|\.\d+)(%|deg)?$/.test(p))) return null;
  // A percentage is a share of `full`; a plain number is divided by `unit`.
  const v = (i: number, full: number, unit = 1) => (parts[i].endsWith('%') ? parseFloat(parts[i]) / 100 * full : parseFloat(parts[i]) / unit);
  const a = parts.length > count ? v(count, 1) : 1;
  switch (fn) {
    case 'rgb': return done({ r: v(0, 1, 255), g: v(1, 1, 255), b: v(2, 1, 255), a }, 'RGB');
    case 'hsl': return done(hslToRgb(v(0, 360), v(1, 1, 100), v(2, 1, 100), a), 'HSL');
    case 'hsv': return done(hsvToRgb(v(0, 360), v(1, 1, 100), v(2, 1, 100), a), 'HSV');
    case 'hwb': {
      const h = v(0, 360), w = v(1, 1, 100), k = v(2, 1, 100);
      if (w + k >= 1) return done({ r: w / (w + k), g: w / (w + k), b: w / (w + k), a }, 'HWB');
      return done(hsvToRgb(h, 1 - w / (1 - k), 1 - k, a), 'HWB');
    }
    case 'lab': return done(labToRgb(v(0, 100), v(1, 125), v(2, 125), a), 'CIELAB');
    case 'lch': return done(labToRgb(v(0, 100), ...cart(v(1, 150), v(2, 360)), a), 'LCH');
    case 'oklab': return done(oklabToRgb(v(0, 1), v(1, 0.4), v(2, 0.4), a), 'OKLab');
    case 'oklch': return done(oklabToRgb(v(0, 1), ...cart(v(1, 0.4), v(2, 360)), a), 'OKLCH');
    case 'cmyk': { const k = v(3, 1, 100); return done({ r: (1 - v(0, 1, 100)) * (1 - k), g: (1 - v(1, 1, 100)) * (1 - k), b: (1 - v(2, 1, 100)) * (1 - k), a: parts.length > 4 ? v(4, 1) : 1 }, 'CMYK'); }
  }
  return null;
}

/** The colour written in every notation the picker offers. Alpha is kept everywhere it can be. */
export function formats(c: Rgb): [string, string][] {
  const f = (v: number, d = 2) => String(+v.toFixed(d));
  const al = c.a < 1 ? ` / ${f(c.a)}` : '';
  const [h, s, l] = rgbToHsl(c), [hv, sv, vv] = rgbToHsv(c);
  const lab = rgbToLab(c), ok = rgbToOklab(c);
  const [lc, lh] = polar(lab[1], lab[2]), [oc, oh] = polar(ok[1], ok[2]);
  const k = 1 - Math.max(c.r, c.g, c.b);
  const cmy = [c.r, c.g, c.b].map((v) => (k < 1 ? (1 - v - k) / (1 - k) : 0));
  const named = c.a === 1 ? NAMED_COLOURS.find(([, x]) => x === toHex(c))?.[0] : undefined;
  return [
    ['Named', named ?? ''], ['HEX', toHex(c)], ['HEX8', toHex8(c)],
    ['RGB', `rgb(${Math.round(c.r * 255)} ${Math.round(c.g * 255)} ${Math.round(c.b * 255)}${al})`],
    ['HSL', `hsl(${f(h, 1)} ${f(s * 100, 1)}% ${f(l * 100, 1)}%${al})`],
    ['HSV', `hsv(${f(hv, 1)} ${f(sv * 100, 1)}% ${f(vv * 100, 1)}%${al})`],
    ['HWB', `hwb(${f(hv, 1)} ${f(Math.min(c.r, c.g, c.b) * 100, 1)}% ${f(k * 100, 1)}%${al})`],
    ['CIELAB', `lab(${f(lab[0])} ${f(lab[1])} ${f(lab[2])}${al})`],
    ['LCH', `lch(${f(lab[0])} ${f(lc)} ${f(lc < 0.02 ? 0 : lh)}${al})`],
    ['OKLab', `oklab(${f(ok[0], 4)} ${f(ok[1], 4)} ${f(ok[2], 4)}${al})`],
    ['OKLCH', `oklch(${f(ok[0], 4)} ${f(oc, 4)} ${f(oc < 0.0002 ? 0 : oh)}${al})`],
    ['CMYK', `cmyk(${cmy.map((v) => `${f(v * 100, 1)}%`).join(' ')} ${f(k * 100, 1)}%${al})`],
  ];
}

const lum = (c: Rgb) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
export function contrast(a: Rgb, b: Rgb): number {
  const mix = a.a < 1 ? { r: a.r * a.a + b.r * (1 - a.a), g: a.g * a.a + b.g * (1 - a.a), b: a.b * a.a + b.b * (1 - a.a), a: 1 } : a;
  const [x, y] = [lum(mix), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
