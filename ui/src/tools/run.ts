// Sends a job to the worker. Cancel ends the worker, which is the only sure way to stop a long job.
import type { jobs, JobName } from './jobs';

export interface Running<T> { done: Promise<T>; cancel(): void }
export class Cancelled extends Error {}

let next = 1;
export function start<N extends JobName>(name: N, args: unknown[], progress?: (done: number) => void): Running<Awaited<ReturnType<(typeof jobs)[N]>>> {
  type Out = Awaited<ReturnType<(typeof jobs)[N]>>;
  if (typeof Worker === 'undefined') {
    // Tests only: every browser the app runs in has workers.
    return { done: import('./jobs').then((m) => (m.jobs[name] as (...a: unknown[]) => Out)(...args, progress)), cancel: () => {} };
  }
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const id = next++;
  let stop = () => {};
  const done = new Promise<Out>((resolve, reject) => {
    const end = () => worker.terminate();
    stop = () => { end(); reject(new Cancelled('Stopped.')); };
    worker.onmessage = (e: MessageEvent<{ id: number; value?: Out; error?: string; progress?: number }>) => {
      if (e.data.id !== id) return;
      if (e.data.progress !== undefined) { progress?.(e.data.progress); return; }
      end();
      if (e.data.error !== undefined) reject(new Error(e.data.error)); else resolve(e.data.value as Out);
    };
    worker.onerror = worker.onmessageerror = () => { end(); reject(new Error('The background work stopped. The file may be too large for this device. Reload the page and try again.')); };
    worker.postMessage({ id, name, args });
  });
  return { done, cancel: () => stop() };
}
export const run = <N extends JobName>(name: N, ...args: unknown[]) => start(name, args).done;
