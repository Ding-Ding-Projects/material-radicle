// Hash routes: #/home, #/repos, #/repo/<rid>/<section>/<rest...>, #/settings/<section>, ...
export interface Location { name: string; params: string[]; raw: string }

export function parse(hash = location.hash): Location {
  const raw = hash.replace(/^#\/?/, '') || 'home';
  const [name, ...params] = raw.split('/').map(decodeURIComponent);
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
