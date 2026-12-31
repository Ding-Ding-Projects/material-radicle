import { access, rm, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const fail = error => ({ ok: false, output: '', error });
const online = r => r.ok && /node is running/i.test(r.output) && !/not running/i.test(r.output);

export async function restartNode(rad, marker = process.env.MR_NODE_RESTART, pause = delay) {
  if (process.env.MR_ENTRYPOINT && !marker) return fail('Restart the Material Radicle container to apply the change.');
  const before = await rad(['node', 'status']);
  if (!online(before)) return fail('Could not confirm the node was running. Check its status before restarting.');
  // The container supervisor owns the listening port and child PID. Let it replace that child.
  if (marker) await writeFile(marker, '', { flag: 'wx', mode: 0o600 });
  try {
    const stop = await rad(['node', 'stop']);
    if (!stop.ok) return stop;
    let started = false;
    for (let i = 0; i < 40; i++) {
      await pause(500);
      if (marker && await access(marker).then(() => true, () => false)) continue;
      const status = await rad(['node', 'status']);
      if (online(status)) {
        if (marker || started) return { ok: true, output: 'Node restarted.' };
      } else if (!marker && !started && /not running|is stopped|node is down/i.test(status.output + ' ' + (status.error || ''))) {
        const start = await rad(['node', 'start']);
        if (!start.ok) return start;
        started = true;
      }
    }
    return fail('Could not verify the restart. Check Node and peers before trying again.');
  } finally {
    if (marker) await rm(marker, { force: true });
  }
}
