// Runs one tool with an argument array. There is no shell, so no value can become a command.
import { spawn as nodeSpawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { StepError, CancelledError } from './errors.mjs';
import { masker, commandLine } from './mask.mjs';
import { L } from './text.mjs';

const TAIL = 20;
const MAX_CAPTURE = 4 * 1024 * 1024;

export function createRun({ signal: jobSignal, log = () => {}, secrets = [], spawn = nodeSpawn } = {}) {
  return function run(tool, args = [], opts = {}) {
    const { timeout = 120_000, onLine, signal = jobSignal, mask = [], input, inputFile, cwd, env, allowFail = false, recovery, quiet = false } = opts;
    if (!Array.isArray(args) || args.some((a) => typeof a !== 'string' || a.includes('\0'))) {
      throw new TypeError('run() needs an array of strings.');
    }
    const hide = masker([...secrets, ...mask]);
    const command = hide(commandLine(tool, args));
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(new CancelledError());
      if (!quiet) log(`> ${command}`);
      let child;
      try {
        child = spawn(tool, args, { cwd, env: env ? { ...process.env, ...env } : process.env, windowsHide: true, shell: false });
      } catch (error) {
        return reject(new StepError(`${tool} could not be started: ${hide(error.message)}`, { command, cause: error, recovery }));
      }
      let stdout = '';
      let stderr = '';
      const tail = [];
      const partial = { out: '', err: '' };
      let timedOut = false;
      const emit = (line) => {
        const safe = hide(line);
        tail.push(safe);
        if (tail.length > TAIL) tail.shift();
        onLine?.(safe);
        if (!quiet) log(safe);
      };
      const feed = (key, chunk) => {
        const parts = (partial[key] + chunk).split(/\r\n|\r|\n/);
        partial[key] = parts.pop();
        for (const line of parts) if (line.trim()) emit(line);
      };
      child.stdout?.on('data', (d) => { const s = String(d); if (stdout.length < MAX_CAPTURE) stdout += s; feed('out', s); });
      child.stderr?.on('data', (d) => { const s = String(d); if (stderr.length < MAX_CAPTURE) stderr += s; feed('err', s); });
      const stop = () => child.kill();
      signal?.addEventListener('abort', stop, { once: true });
      const timer = timeout > 0 ? setTimeout(() => { timedOut = true; child.kill(); }, timeout) : null;
      const finish = () => { if (timer) clearTimeout(timer); signal?.removeEventListener('abort', stop); };
      child.on('error', (error) => {
        finish();
        const missing = error.code === 'ENOENT';
        const text = missing ? L(`${tool} is not installed or not on PATH.`, `${tool} 未安裝，或者唔喺 PATH 入面。`) : hide(error.message);
        reject(Object.assign(new StepError(text, { command, cause: error, recovery }), { missing }));
      });
      child.on('close', (code) => {
        finish();
        if (partial.out.trim()) emit(partial.out);
        if (partial.err.trim()) emit(partial.err);
        if (signal?.aborted) return reject(new CancelledError());
        const result = { code, stdout, stderr, lines: [...tail] };
        if (timedOut) return reject(new StepError(L(`${tool} did not finish in ${Math.round(timeout / 1000)} seconds.`, `${tool} 喺 ${Math.round(timeout / 1000)} 秒內未完成。`), { command, code, tail: result.lines, recovery }));
        if (code !== 0 && !allowFail) return reject(new StepError(L(`${tool} failed with exit code ${code}.`, `${tool} 執行失敗，結束代碼 ${code}。`), { command, code, tail: result.lines, recovery }));
        resolve(result);
      });
      if (inputFile) {
        const stream = createReadStream(inputFile);
        stream.on('error', () => child.kill());
        child.stdin.on('error', () => {});
        stream.pipe(child.stdin);
      } else if (child.stdin) {
        child.stdin.on('error', () => {});
        child.stdin.end(input ?? '');
      }
    });
  };
}
