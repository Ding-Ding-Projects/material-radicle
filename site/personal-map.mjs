// The site's own choices and the shared ones name the same things differently.
export function toShared(site, shared) {
  return {
    language: site.lang, theme: site.theme === 'auto' ? 'system' : site.theme, seedColor: site.accent, look: site.plain ? 'plain' : 'modern', fontScale: site.size / 100,
    reducedMotion: site.motion === false ? 'on' : shared.reducedMotion === 'on' ? 'system' : shared.reducedMotion,
  };
}
/** Only what differs, so the two never answer each other for ever. */
export function toSite(shared, site) {
  const next = { lang: shared.language, theme: shared.theme === 'system' ? 'auto' : shared.theme, accent: shared.seedColor.toLowerCase(), plain: shared.look === 'plain', size: Math.round(shared.fontScale * 100), motion: shared.reducedMotion !== 'on' };
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== site[k]));
}
