// One-time codes: RFC 4226 (HOTP) and RFC 6238 (TOTP), base32 and otpauth:// addresses.
export type Algorithm = 'SHA1' | 'SHA256' | 'SHA512';
export interface TotpParams { algorithm: Algorithm; digits: number; period: number }
export interface Otpauth extends TotpParams { issuer: string; account: string; secret: string }
export const DEFAULTS: TotpParams = { algorithm: 'SHA1', digits: 6, period: 30 };
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Decode(input: string): Uint8Array | null {
  const s = input.replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase();
  if (!s || s.length > 256 || [...s].some((c) => !ALPHABET.includes(c))) return null;
  const out: number[] = [];
  let bits = 0, value = 0;
  for (const c of s) {
    value = ((value << 5) | ALPHABET.indexOf(c)) & 0xffffff;
    bits += 5;
    if (bits >= 8) { bits -= 8; out.push((value >> bits) & 255); }
  }
  return out.length ? new Uint8Array(out) : null;
}

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0, value = 0, out = '';
  for (const b of bytes) {
    value = ((value << 8) | b) & 0xffffff;
    bits += 8;
    while (bits >= 5) { bits -= 5; out += ALPHABET[(value >> bits) & 31]; }
  }
  return bits ? out + ALPHABET[(value << (5 - bits)) & 31] : out;
}

export const newSecret = () => base32Encode(crypto.getRandomValues(new Uint8Array(20)));
export const grouped = (s: string, size = 4) => s.replace(new RegExp(`(.{${size}})(?=.)`, 'g'), '$1 ');

export async function hotp(secret: Uint8Array, counter: number, p: TotpParams = DEFAULTS): Promise<string> {
  const data = new Uint8Array(8);
  new DataView(data.buffer).setBigUint64(0, BigInt(counter));
  const hash = `SHA-${p.algorithm.slice(3)}`;
  const key = await crypto.subtle.importKey('raw', secret as BufferSource, { name: 'HMAC', hash }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, data));
  const at = mac[mac.length - 1] & 15;
  const code = ((mac[at] & 127) << 24 | mac[at + 1] << 16 | mac[at + 2] << 8 | mac[at + 3]) >>> 0;
  return String(code % 10 ** p.digits).padStart(p.digits, '0');
}

export const totp = (secret: string, atMs: number, p: TotpParams = DEFAULTS) => {
  const key = base32Decode(secret);
  return key ? hotp(key, Math.floor(atMs / 1000 / p.period), p) : Promise.resolve('');
};
export const secondsLeft = (atMs: number, period: number) => period - (Math.floor(atMs / 1000) % period);

/** Accepts the code for now and one step either side, for a slightly wrong clock. */
export async function checkTotp(secret: string, code: string, p: TotpParams = DEFAULTS, atMs = Date.now()): Promise<boolean> {
  const given = code.replace(/\s/g, '');
  for (const step of [0, -1, 1]) if (given === (await totp(secret, atMs + step * p.period * 1000, p))) return true;
  return false;
}

export function cleanParams(raw: { algorithm?: unknown; digits?: unknown; period?: unknown }): TotpParams {
  const digits = Number(raw.digits), period = Number(raw.period);
  return {
    algorithm: ['SHA1', 'SHA256', 'SHA512'].includes(String(raw.algorithm).toUpperCase()) ? (String(raw.algorithm).toUpperCase() as Algorithm) : 'SHA1',
    digits: Number.isInteger(digits) && digits >= 6 && digits <= 8 ? digits : 6,
    period: Number.isInteger(period) && period >= 5 && period <= 300 ? period : 30,
  };
}

export function parseOtpauth(uri: string): Otpauth | null {
  if (uri.length > 2000) return null;
  let url: URL;
  try { url = new URL(uri.trim()); } catch { return null; }
  if (url.protocol !== 'otpauth:' || url.host.toLowerCase() !== 'totp') return null;
  const secret = (url.searchParams.get('secret') ?? '').replace(/[\s=]/g, '').toUpperCase();
  if (!base32Decode(secret)) return null;
  const digits = url.searchParams.get('digits') ?? '6', period = url.searchParams.get('period') ?? '30', algorithm = (url.searchParams.get('algorithm') ?? 'SHA1').toUpperCase();
  const params = cleanParams({ digits, period, algorithm });
  // A value we cannot honour is refused, not silently replaced: the codes would be wrong.
  if (String(params.digits) !== digits || String(params.period) !== period || params.algorithm !== algorithm) return null;
  let label: string;
  try { label = decodeURIComponent(url.pathname.replace(/^\//, '')); } catch { return null; }
  const colon = label.indexOf(':');
  const issuer = (url.searchParams.get('issuer') ?? (colon > 0 ? label.slice(0, colon) : '')).slice(0, 60);
  const account = (colon >= 0 ? label.slice(colon + 1) : label).trim().slice(0, 80);
  return { issuer, account, secret, ...params };
}

export function otpauthUri(o: Otpauth): string {
  const label = o.issuer ? `${encodeURIComponent(o.issuer)}:${encodeURIComponent(o.account)}` : encodeURIComponent(o.account);
  return `otpauth://totp/${label}?secret=${o.secret}${o.issuer ? `&issuer=${encodeURIComponent(o.issuer)}` : ''}&algorithm=${o.algorithm}&digits=${o.digits}&period=${o.period}`;
}
