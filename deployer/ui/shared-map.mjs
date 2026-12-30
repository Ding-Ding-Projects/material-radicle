// Keeps the settings this app stores itself in step with the shared ones, which use other words.
const LANG = { en: 'en', 'zh-HK': 'yue', both: 'both' };
const MOTION = { system: 'system', reduced: 'on', full: 'off' };
const back = (map, value) => Object.keys(map).find((k) => map[k] === value);

/** This app's settings, in the shared parts' words. */
export const toShared = (s, shipped) => ({ language: LANG[s.language] ?? 'en', theme: s.theme, look: s.look, reducedMotion: MOTION[s.motion] ?? 'system', sounds: s.sound !== false, displayName: s.displayName || shipped });
/** The other way round: only what this app keeps itself, and only what differs. */
export function toOwn(shared, own, shipped) {
  const next = { language: back(LANG, shared.language), theme: shared.theme, look: shared.look, motion: back(MOTION, shared.reducedMotion), sound: shared.sounds, displayName: shared.displayName === shipped ? '' : shared.displayName };
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== undefined && v !== own[k]));
}
