// "Viewed" ticks on changed files, kept on this device by pull request, update and file.
const KEY = 'mr-viewed';
const MAX = 2000;

function read(): string[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

export const isViewed = (scope: string, path: string): boolean => read().includes(`${scope}:${path}`);

export function setViewed(scope: string, path: string, on: boolean): void {
  const id = `${scope}:${path}`;
  const rest = read().filter((x) => x !== id);
  try { localStorage.setItem(KEY, JSON.stringify(on ? [...rest, id].slice(-MAX) : rest)); } catch { /* private window */ }
}
