// Fetches a schedule's value from an address the person typed. It only reads small JSON answers,
// follows no redirects, sends no cookies and refuses link-local and cloud metadata addresses.
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export const MAX_BYTES = 16 * 1024;
// An IPv4 address written inside an IPv6 one, dotted or as two hex groups, is judged as IPv4.
export const unmapped = (ip) => {
  const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(ip);
  if (!hex) return ip.replace(/^::ffff:/i, '');
  const [a, b] = [parseInt(hex[1], 16), parseInt(hex[2], 16)];
  return [a >> 8, a & 255, b >> 8, b & 255].join('.');
};
const loopback = (ip) => ip === '::1' || /^127\./.test(ip);
const linkLocal = (ip) => /^169\.254\./.test(ip) || /^fe[89ab]/i.test(ip) || ip === '0.0.0.0' || ip === '::' || ip === 'fd00:ec2::254';
const privateRange = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip) || /^f[cd]/i.test(ip);

/** Throws with a plain reason when the address may not be fetched. `lan` allows private addresses. */
export async function checkAddress(address, { lan = false, resolve = lookup } = {}) {
  let url;
  try { url = new URL(String(address)); } catch { throw new Error('That is not an address.'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only http and https addresses are read.');
  if (url.username || url.password) throw new Error('Do not put a name or password in the address.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const ips = isIP(host) ? [host] : (await resolve(host, { all: true })).map((a) => a.address);
  if (!ips.length) throw new Error('The name did not resolve.');
  const plain = ips.map(unmapped);
  if (plain.some(linkLocal)) throw new Error('That address is not allowed.');
  if (!lan && plain.some((ip) => privateRange(ip))) throw new Error('Addresses on the local network are only allowed for Home Assistant.');
  if (url.protocol === 'http:' && !plain.every((ip) => loopback(ip) || (lan && privateRange(ip)))) throw new Error('Plain http is only allowed for this computer, or Home Assistant on the local network.');
  return url;
}

export async function scheduleFetch({ url: address, token, lan }, { fetchImpl = fetch, resolve } = {}) {
  try {
    const url = await checkAddress(address, { lan: lan === true, resolve });
    if (token !== undefined && (typeof token !== 'string' || token.length > 1024 || /[\r\n]/.test(token))) throw new Error('That token is not usable.');
    const res = await fetchImpl(url.href, { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(5000), headers: { accept: 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
    if (!res.ok) return { ok: false, error: `The address answered ${res.status}.` };
    let size = 0;
    const parts = [];
    for await (const chunk of res.body) {
      size += chunk.length;
      if (size > MAX_BYTES) return { ok: false, error: 'The answer is larger than 16 KiB.' };
      parts.push(chunk);
    }
    return { ok: true, body: Buffer.concat(parts).toString('utf8') };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}
