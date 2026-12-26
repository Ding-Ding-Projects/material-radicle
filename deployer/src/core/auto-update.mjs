// Keeps deployed hosts up to date by themselves. Every six hours (and a few minutes after start) it
// asks each deployed host that can update whether work is running; when it is quiet, it runs the
// target's own update, which only takes the project's published image, keeps the old container
// until the new one is healthy and goes back by itself if it is not. A failed update waits for the
// next round instead of trying again at once. Each instance has its own switch (autoUpdate).
const SIX_HOURS = 6 * 60 * 60_000;

export function startAutoUpdate({ engine, fetchImpl = fetch, log = () => {}, every = SIX_HOURS, first = 3 * 60_000, enabled = () => true } = {}) {
  const tried = new Map(); // instance id -> last try time

  async function quiet(url) {
    if (!url) return false;
    try {
      const r = await fetchImpl(`${url.replace(/\/$/, '')}/auth/status`, { signal: AbortSignal.timeout(10_000), redirect: 'error' });
      if (!r.ok) return false;
      const body = await r.json();
      return body.busy !== true;
    } catch { return false; }
  }

  async function round() {
    if (!enabled()) return [];
    const done = [];
    for (const item of engine.instances()) {
      if (!item.actions?.includes('update') || item.autoUpdate === false) continue;
      if (Date.now() - (tried.get(item.id) ?? 0) < every - 60_000) continue;
      if (!(await quiet(item.url))) { done.push({ id: item.id, name: item.name, waited: true }); log(`${item.name}: waiting for a quiet moment to update`); continue; }
      tried.set(item.id, Date.now());
      try {
        const job = engine.action(item.id, 'update');
        const end = await job.finished;
        if (!end?.ok) throw new Error(end?.failure?.message ?? 'The update did not finish.');
        done.push({ id: item.id, name: item.name, ok: true, result: end.result });
        log(`${item.name}: ${end.result?.detail ?? 'updated'}`);
      } catch (error) {
        done.push({ id: item.id, name: item.name, ok: false, error: String(error?.message ?? error) });
        log(`${item.name}: the update did not work and will be tried again later`);
      }
    }
    return done;
  }

  const timers = [setTimeout(() => void round().catch(() => {}), first), setInterval(() => void round().catch(() => {}), every)];
  for (const t of timers) t.unref?.();
  return { round, stop: () => { clearTimeout(timers[0]); clearInterval(timers[1]); } };
}
