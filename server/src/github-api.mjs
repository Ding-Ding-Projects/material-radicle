// Reads the owner's repositories from the GitHub REST API with a token they entered. The token
// goes only to the API address it was entered for, in a header, and never into an address, a log
// line or an answer to the page. Every page of a list is followed through the Link header.

export const GITHUB_API = 'https://api.github.com';
const MAX_PAGES = 100; // 100 pages of 100 repositories

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** The API address to use, or null. https always; http only on this computer, for tests. */
export function apiOrigin(text) {
  if (text === undefined || text === null || text === '') return GITHUB_API;
  let url;
  try { url = new URL(String(text)); } catch { return null; }
  if (url.username || url.password || url.search || url.hash) return null;
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOOPBACK.has(url.hostname))) return null;
  // GitHub Enterprise Server answers under /api/v3.
  const path = url.pathname.replace(/\/+$/, '');
  if (path && path !== '/api/v3') return null;
  return url.origin + path;
}

/** The web address repositories are cloned from for an API address. */
export function webOrigin(api) {
  const url = new URL(api);
  return url.origin === GITHUB_API ? 'https://github.com' : url.origin;
}

/** Whether a clone address from the API may be used: it must be on the same web address. */
export function cloneAllowed(cloneUrl, api) {
  let url;
  try { url = new URL(String(cloneUrl)); } catch { return false; }
  if (url.username || url.password || url.search || url.hash) return false;
  return url.origin === webOrigin(api) && /^\/[\w.-]+\/[\w.-]+(\.git)?$/.test(url.pathname);
}

/** Removes a secret from text, so an error message can be shown. */
export const hide = (text, secret) => (secret && secret.length >= 4 ? String(text).split(secret).join('***') : String(text));

function nextLink(header) {
  for (const part of String(header ?? '').split(',')) {
    const m = /<([^>]+)>\s*;\s*rel="next"/.exec(part);
    if (m) return m[1];
  }
  return null;
}

async function get(fetchFn, api, token, url) {
  // A redirect could carry the token somewhere else, so none is followed.
  const r = await fetchFn(url, { headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28', 'user-agent': 'material-radicle' }, redirect: 'manual' });
  if (r.status === 401) throw new Error('GitHub did not accept this token. Make a new one and enter it again.');
  if (r.status === 403 || r.status === 429) throw new Error(r.headers.get('x-ratelimit-remaining') === '0' ? 'GitHub says this token has used up its requests for now. Try again in an hour.' : 'GitHub refused the request. The token may lack the repo or read:org permission.');
  if (r.status < 200 || r.status > 299) throw new Error(`GitHub answered HTTP ${r.status}.`);
  return { body: await r.json(), next: nextLink(r.headers.get('link')) };
}

/** Every item of a list, page by page. The next page must be on the same API address. */
export async function listAll(fetchFn, api, token, path) {
  const out = [];
  let url = `${api}${path}`;
  for (let page = 0; url; page++) {
    if (page >= MAX_PAGES) throw new Error('GitHub sent more pages than the app reads.');
    const { body, next } = await get(fetchFn, api, token, url);
    if (!Array.isArray(body)) throw new Error('GitHub sent something that is not a list.');
    out.push(...body);
    if (next && new URL(next).origin !== new URL(api).origin) throw new Error('GitHub pointed the next page at another address.');
    url = next;
  }
  return out;
}

/** The account a token belongs to. */
export async function whoAmI(fetchFn, api, token) {
  const { body } = await get(fetchFn, api, token, `${api}/user`);
  if (!body || typeof body.login !== 'string') throw new Error('GitHub did not say whose token this is.');
  return { login: body.login, name: typeof body.name === 'string' ? body.name : '' };
}

const str = (v, max = 500) => (typeof v === 'string' ? v.slice(0, max) : '');

/** The parts of a GitHub repository the app shows and syncs. */
export function mapRepo(raw, account) {
  const visibility = raw.private ? 'private' : str(raw.visibility, 20) === 'internal' ? 'internal' : 'public';
  return {
    id: `${account.api}#${Number(raw.id) || 0}`,
    account: account.login,
    owner: str(raw.owner?.login, 100),
    ownerType: raw.owner?.type === 'Organization' ? 'org' : 'user',
    name: str(raw.name, 100),
    fullName: str(raw.full_name, 200),
    description: str(raw.description, 500),
    language: str(raw.language, 50),
    bytes: Math.max(0, Number(raw.size) || 0) * 1024, // GitHub gives KiB
    stars: Math.max(0, Number(raw.stargazers_count) || 0),
    private: visibility !== 'public',
    visibility,
    fork: raw.fork === true,
    archived: raw.archived === true,
    template: raw.is_template === true,
    topics: Array.isArray(raw.topics) ? raw.topics.filter((t) => typeof t === 'string').slice(0, 30) : [],
    pushedAt: Date.parse(raw.pushed_at) || 0,
    defaultBranch: str(raw.default_branch, 200) || 'main',
    cloneUrl: str(raw.clone_url, 1000),
    webUrl: str(raw.html_url, 1000),
  };
}

/** Every repository the token's owner can reach: their own, their organisations' and shared ones. */
export async function listRepos(fetchFn, account, token) {
  const raw = await listAll(fetchFn, account.api, token, '/user/repos?per_page=100&affiliation=owner,collaborator,organization_member&sort=pushed');
  const seen = new Set();
  return raw.map((r) => mapRepo(r, account)).filter((r) => r.fullName && !seen.has(r.id) && seen.add(r.id));
}

/**
 * Downloads one release file to `dest`. GitHub answers with a redirect to its file storage; the
 * token goes only to the API address, never to where the redirect points.
 */
export async function downloadAsset(fetchFn, api, token, assetUrl, write) {
  if (new URL(assetUrl).origin !== new URL(api).origin) throw new Error('The release file is not on the GitHub address.');
  const first = await fetchFn(assetUrl, { headers: { accept: 'application/octet-stream', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28', 'user-agent': 'material-radicle' }, redirect: 'manual' });
  let res = first;
  if (first.status >= 300 && first.status < 400) {
    const to = first.headers.get('location');
    if (!to || new URL(to).protocol !== 'https:') throw new Error('GitHub sent the release file somewhere unexpected.');
    res = await fetchFn(to, { headers: { 'user-agent': 'material-radicle' }, redirect: 'follow' });
  }
  if (!res.ok || !res.body) throw new Error(`GitHub answered HTTP ${res.status} for a release file.`);
  await write(res.body);
}
