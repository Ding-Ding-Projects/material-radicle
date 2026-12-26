// The newest published desktop and appliance releases, read from GitHub when the site is built.
// Nothing is guessed: when the list cannot be read, the download page links the releases page.
const API = 'https://api.github.com/repos/Ding-Ding-Projects/material-radicle/releases?per_page=100';

export function pickReleases(list) {
  const newest = (pattern) => {
    // The API does not list releases in the order they were published.
    const r = list.filter((x) => !x.draft && !x.prerelease && pattern.test(x.tag_name)).sort((a, b) => String(b.published_at).localeCompare(String(a.published_at)))[0];
    if (!r) return null;
    return {
      tag: r.tag_name, date: String(r.published_at).slice(0, 10), url: r.html_url,
      assets: r.assets.map((a) => ({ name: a.name, size: a.size, url: a.browser_download_url, sha256: a.digest?.startsWith('sha256:') ? a.digest.slice(7) : '' })),
    };
  };
  // The arm64 appliance has its own releases; the download page offers the x86-64 one.
  return { desktop: newest(/^desktop-v/), linux: newest(/^desktop-linux-v/), appliance: newest(/^appliance-\d/) };
}

export async function readReleases(fetchImpl = fetch) {
  try {
    const headers = { accept: 'application/vnd.github+json', 'user-agent': 'site-build' };
    if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const r = await fetchImpl(API, { headers, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
    return pickReleases(await r.json());
  } catch (e) {
    console.warn(`The releases could not be read (${e.message}), so the download page only links the releases page.`);
    return { desktop: null, linux: null, appliance: null };
  }
}
