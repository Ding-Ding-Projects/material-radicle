// Hash routes: #/home, #/repos, #/repo/<rid>/<section>/<rest...>, #/settings/<section>, ...
export interface Location { name: string; params: string[]; raw: string }

let drawn: string | null = null;
/** The address of the page being drawn: with docked tabs it need not be the one in the address bar. */
export const viewHash = (): string => drawn ?? location.hash;
export function inRoute<T>(hash: string, work: () => T): T {
  const before = drawn;
  drawn = hash;
  try { return work(); } finally { drawn = before; }
}

export function parse(hash = viewHash()): Location {
  const raw = hash.replace(/^#\/?/, '') || 'home';
  const [first, ...params] = raw.split('/').map(decodeURIComponent);
  // Saved tabs and links from older versions used another name for the Activity page.
  const name = first === 'confusion' ? 'activity' : first;
  return { name, params, raw };
}

export function href(...parts: string[]): string {
  return '#/' + parts.map((p) => encodeURIComponent(p).replace(/%2F/g, '/')).join('/');
}

export function go(...parts: string[]): void {
  location.hash = href(...parts);
}

export function onRoute(cb: (l: Location) => void): void {
  addEventListener('hashchange', () => cb(parse()));
}
