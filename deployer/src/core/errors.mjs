// A failure the user can act on. `recovery` items are text, or { text, values } when the app can
// offer "try again with these choices".
export class StepError extends Error {
  constructor(text, { command, code, tail, recovery, cause } = {}) {
    super(typeof text === 'string' ? text : text.en, { cause });
    this.name = 'StepError';
    this.text = text;
    this.command = command;
    this.code = code;
    this.tail = tail ?? [];
    this.recovery = recovery ?? [];
  }
}

export class CancelledError extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'CancelledError';
  }
}

export const throwIfCancelled = (signal) => { if (signal?.aborted) throw new CancelledError(); };

export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new CancelledError());
    const done = () => { signal?.removeEventListener('abort', stop); resolve(); };
    const stop = () => { clearTimeout(timer); reject(new CancelledError()); };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', stop, { once: true });
  });
}
