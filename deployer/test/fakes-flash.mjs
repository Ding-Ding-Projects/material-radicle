// A made up set of drives, release list and elevated writer, for tests and screen captures.
// The writer talks over the real private pipe but opens no disk.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { connect } from 'node:net';
import { sleep } from '../src/core/errors.mjs';
import { qcow2Fixture, CLUSTER, PLAIN, PACKED as PACKED_CLUSTER } from './qcow2-fixture.mjs';

export const sha = (data) => createHash('sha256').update(data).digest('hex');

export const disk = (over = {}) => ({
  number: 3, serial: 'AA00117C21', size: 32_000_000_000, bus: 'USB', model: 'SanDisk Ultra', removable: true,
  isBoot: false, isSystem: false, readOnly: false, refusal: '',
  volumes: [{ letter: 'E', path: '', label: 'BACKUP', fs: 'exFAT', size: 30_000_000_000, used: 14_200_000_000 }], ...over,
});

export const sampleDisks = () => [
  disk({ number: 0, serial: 'NVME1', bus: 'NVMe', model: 'Built in', removable: false, isSystem: true, refusal: 'built-in', volumes: [] }),
  disk(),
  disk({ number: 4, serial: 'BB0004B9', size: 16_000_000_000, model: 'Kingston DataTraveler', volumes: [] }),
  disk({ number: 5, serial: 'CC0011AF', size: 8_000_000_000, model: 'Generic Flash', refusal: 'too-small', volumes: [] }),
];

// 300,000 bytes of 0x07 as zstd wrote them, so Node versions without zstd can use them too.
const PACKED = 'KLUv/aDgkwQAVAAAEAcHAQD7/znAAgIAEAcDnwQH';

// A release list holding one checked image per processor, and the files themselves.
export function fakeReleases({ arm64 = true, split = false } = {}) {
  // What each download must end up as: the x86_64 qcow2 turned into a raw disk, the arm64 file unpacked.
  const image = Buffer.alloc(8 * CLUSTER);
  PLAIN.copy(image, CLUSTER);
  PACKED_CLUSTER.copy(image, 5 * CLUSTER);
  const armImage = Buffer.alloc(300_000, 7);
  const files = new Map();
  const release = (tag, name, packed) => {
    const pieces = split ? [[`${name}.part-00`, packed.subarray(0, 10)], [`${name}.part-01`, packed.subarray(10)]] : [[name, packed]];
    const sums = [...pieces.map(([n, data]) => `${sha(data)}  ${n}`), `${sha(packed)}  ${name}`].join('\n');
    const assets = [...pieces, ['APPLIANCE-SHA256SUMS.txt', Buffer.from(sums)]].map(([n, data]) => {
      const url = `https://downloads.example/${tag}/${n}`;
      files.set(url, data);
      return { name: n, browser_download_url: url, size: data.length };
    });
    return { tag_name: tag, draft: false, assets };
  };
  const list = [release('appliance-12-0123456789ab', 'material-radicle-appliance.qcow2', qcow2Fixture())];
  if (arm64) list.unshift(release('appliance-arm64-13-0123456789ab', 'material-radicle-appliance-arm64.img.zst', Buffer.from(PACKED, 'base64')));
  const fetchImpl = async (url) => {
    const address = String(url);
    if (address.startsWith('https://api.github.com/')) return new Response(JSON.stringify(list), { status: 200 });
    const data = files.get(address);
    return data ? new Response(data, { status: 200, headers: { 'content-length': String(data.length) } }) : new Response('missing', { status: 404 });
  };
  return { fetchImpl, files, image, armImage };
}

const decode = (base64) => Buffer.from(base64, 'base64').toString('utf16le');
const reply = (stdout = '', code = 0) => ({ code, stdout, stderr: '', lines: stdout.split('\n').filter(Boolean) });

// ctx.run for the drive targets. `writer` chooses what the pretend elevated writer does.
export function fakeDrives({ disks = sampleDisks(), writer = 'done', delay = 0, neighbours = '' } = {}) {
  const state = { disks, writer, jobs: [], calls: [] };

  async function pretend(boot, signal) {
    const script = decode(boot);
    const jobFile = /\$MrdJob = '((?:[^']|'')+)'/.exec(script)[1].replaceAll("''", "'");
    const job = JSON.parse(await readFile(jobFile, 'utf8'));
    state.jobs.push(job);
    const pipe = connect(`\\\\.\\pipe\\${job.pipe}`);
    pipe.setEncoding('utf8');
    const lines = [];
    let notify = () => {};
    pipe.on('data', (text) => { lines.push(...text.split('\n').filter(Boolean)); notify(); });
    pipe.on('error', () => {});
    const stop = () => pipe.destroy();
    signal?.addEventListener('abort', stop, { once: true });
    const send = (message) => pipe.write(`${JSON.stringify(message)}\n`);
    send({ type: 'hello', token: job.token });
    while (!lines.length) await new Promise((resolve) => { notify = resolve; });
    if (lines.shift() !== 'go') return pipe.end();
    const total = job.image.bytes;
    let erased = false;
    const end = async (message) => { send(message); pipe.end(); await sleep(50); };
    for (const stage of ['checking', 'image', 'locking', 'erasing', 'writing', 'verifying']) {
      send({ type: 'stage', name: stage });
      erased ||= stage === 'erasing';
      if (stage === 'writing' || stage === 'verifying') {
        for (const part of [0.25, 0.6, 1]) {
          await sleep(delay);
          if (lines.includes('cancel')) return end({ type: 'error', code: 'cancelled', message: 'Cancelled.', stage, erased });
          send({ type: 'progress', stage, done: Math.round(total * part), total });
        }
      }
      if (stage === 'writing' && state.writer === 'mismatch') return end({ type: 'error', code: 'mismatch', message: 'Different.', stage: 'verifying', erased });
    }
    await end({ type: 'done', sha256: job.image.sha256, bytes: total });
  }

  state.run = async (tool, args, opts = {}) => {
    state.calls.push({ tool, args });
    if (tool === 'arp') return reply(neighbours);
    if (tool !== 'powershell.exe') throw new Error(`${tool} is not faked.`);
    const script = decode(args.at(-1));
    if (script.includes('Get-MrdReport')) return reply(JSON.stringify({ disks: state.disks }));
    if (state.writer === 'denied') return reply('The operation was canceled by the user.', 1223);
    await pretend(/-EncodedCommand ([A-Za-z0-9+/=]+)'/.exec(script)[1], opts.signal);
    return reply();
  };
  return state;
}
