// Starts a program with an argument list, never through a shell, and collects what it says.
import { execFile } from 'node:child_process';

export function run(file, args, { timeoutMs = 60_000 } = {}) {
  return new Promise((done) => {
    execFile(file, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) => {
      done({ ok: !error, output: String(stdout), error: error ? String(stderr || stdout || error.message).trim().slice(0, 2000) : undefined });
    });
  });
}
