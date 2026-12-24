// One writer at a time for each file. Two deployments can want the same release at once; the second
// waits, then finds the finished file instead of writing into the first one's partial file.
// Within one app process only, which is enough: the app allows a single instance.
import { resolve } from 'node:path';
import { CancelledError, throwIfCancelled } from './errors.mjs';

const queues = new Map();

export async function exclusive(key, work, signal) {
  const name = process.platform === 'win32' ? resolve(key).toLowerCase() : resolve(key);
  const before = queues.get(name) ?? Promise.resolve();
  let release;
  const mine = new Promise((done) => { release = done; });
  // Still waits for those ahead even if this caller gives up, so nobody behind it starts early.
  const tail = before.then(() => mine);
  queues.set(name, tail);
  tail.then(() => { if (queues.get(name) === tail) queues.delete(name); });
  let stop;
  try {
    throwIfCancelled(signal);
    await (signal
      ? Promise.race([before, new Promise((_, reject) => { stop = () => reject(new CancelledError()); signal.addEventListener('abort', stop, { once: true }); })])
      : before);
    return await work();
  } finally {
    if (stop) signal.removeEventListener('abort', stop);
    release();
  }
}
