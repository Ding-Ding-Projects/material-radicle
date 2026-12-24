// Picks the published appliance that matches this app, and fetches its disk image.
import { RELEASES_API, pickRelease, fetchAppliance, latestAppliance } from '../core/appliance.mjs';

const shape = (r) => ({ tag: r.tag_name, commit: r.tag_name.split('-').pop(), assets: r.assets.map((a) => ({ name: a.name, url: a.browser_download_url, size: a.size })) });

// The release built from the same commit as this app, otherwise the newest one.
export async function matchingAppliance(ctx) {
  const commit = ctx.source?.info()?.commit?.slice(0, 12);
  if (commit && /^[0-9a-f]{12}$/.test(commit)) {
    const response = await fetch(RELEASES_API, { signal: ctx.signal, headers: { accept: 'application/vnd.github+json', 'user-agent': 'material-radicle-deploy' } });
    if (response.ok) {
      const found = pickRelease((await response.json()).filter((r) => r.tag_name?.endsWith(`-${commit}`)));
      if (found) return shape(found);
    }
  }
  return latestAppliance({ signal: ctx.signal });
}

export function percentLogger(ctx, label) {
  let last = -1;
  return (done, total) => {
    const step = total ? Math.floor((done / total) * 10) * 10 : -1;
    if (step > last) { last = step; ctx.log(`${label} ${step}%`); }
  };
}

// Downloads (resuming), joins parts and checks SHA-256. Returns { path, sha256, release }.
export function fetchImage(ctx, release) {
  const onProgress = percentLogger(ctx, 'Download');
  return fetchAppliance({ signal: ctx.signal, settings: ctx.settings, download: (url, options) => ctx.download(url, { onProgress, ...options }) }, 'qcow2', release);
}

