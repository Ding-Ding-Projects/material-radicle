// The one worker for the tools, so a large job never stops the page answering.
import { jobs, JobName } from './jobs';

self.addEventListener('message', async (e: MessageEvent<{ id: number; name: JobName; args: unknown[] }>) => {
  const { id, name, args } = e.data;
  try {
    const value = await (jobs[name] as (...a: unknown[]) => unknown)(...args, (done: number) => self.postMessage({ id, progress: done }));
    self.postMessage({ id, value });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
});
