// Ports, local network addresses and HTTP health checks.
import { createServer } from 'node:net';
import { networkInterfaces } from 'node:os';
import { sleep, throwIfCancelled, StepError } from './errors.mjs';
import { L } from './text.mjs';

export const HEALTH_PATH = '/api/v1/node';

export function canListen(port, host = '0.0.0.0') {
  return new Promise((resolve) => {
    const server = createServer();
    server.once('error', () => resolve(false));
    server.listen({ port, host, exclusive: true }, () => server.close(() => resolve(true)));
  });
}

// `taken` lists ports that are spoken for elsewhere (recorded instances, a remote machine).
// With local: false nothing is probed on this computer.
export async function freePort(preferred, { taken = [], local = true, probe = canListen } = {}) {
  const used = new Set(taken.map(Number));
  for (let port = preferred; port < Math.min(preferred + 500, 65536); port++) {
    if (used.has(port)) continue;
    if (!local || (await probe(port))) return port;
  }
  throw new StepError(L(`No free port was found from ${preferred} upwards.`, `由 ${preferred} 起搵唔到可用嘅連接埠。`));
}

export function isPrivateAddress(ip) {
  if (ip.includes(':')) return /^(::1$|fe80:|f[cd])/i.test(ip);
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
}

const VIRTUAL = /(vethernet|vmware|virtualbox|vbox|wsl|docker|hyper-v|loopback|br-|veth)/i;

// Real adapters first, home network ranges first.
export function lanAddresses(interfaces = networkInterfaces()) {
  const found = [];
  for (const [name, list] of Object.entries(interfaces)) {
    for (const entry of list ?? []) {
      if (entry.internal || (entry.family !== 'IPv4' && entry.family !== 4) || entry.address.startsWith('169.254.')) continue;
      const score = (VIRTUAL.test(name) ? 10 : 0) + (entry.address.startsWith('192.168.') ? 0 : entry.address.startsWith('10.') ? 1 : 2);
      found.push({ address: entry.address, name, score, public: !isPrivateAddress(entry.address) });
    }
  }
  return found.sort((a, b) => a.score - b.score);
}

export async function checkHealth(url, { fetchImpl = fetch, timeout = 5000, signal } = {}) {
  const target = new URL(HEALTH_PATH, url).toString();
  const checkedAt = new Date().toISOString();
  try {
    const limit = AbortSignal.timeout(timeout);
    const response = await fetchImpl(target, { signal: signal ? AbortSignal.any([signal, limit]) : limit, redirect: 'manual' });
    const ok = response.status === 200;
    let body;
    if (ok) body = await response.json().catch(() => undefined);
    // The web part can answer while the node behind it never started, and says so in `state`.
    const stopped = body?.state === 'stopped';
    return { ok: ok && body !== undefined && !stopped, status: response.status, body, url: target, checkedAt, detail: stopped ? 'the Radicle node is stopped' : `HTTP ${response.status}` };
  } catch (error) {
    throwIfCancelled(signal);
    return { ok: false, url: target, checkedAt, detail: error.cause?.code ?? error.name };
  }
}

// Polls until the health address answers or the bound is reached. `alive` can end the wait early.
export async function waitForHealth(url, { timeout = 180_000, interval = 2000, signal, fetchImpl, alive, onWait } = {}) {
  const end = Date.now() + timeout;
  let last;
  for (;;) {
    throwIfCancelled(signal);
    last = await checkHealth(url, { fetchImpl, signal });
    if (last.ok) return last;
    onWait?.(last);
    if (alive && !(await alive())) return { ...last, stopped: true };
    if (Date.now() + interval > end) return last;
    await sleep(interval, signal);
  }
}
