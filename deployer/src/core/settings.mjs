// The app's own settings, validated on every write.
import { isAbsolute } from 'node:path';
import { readJson, writeJson } from './jsonfile.mjs';

const CHOICES = {
  theme: ['system', 'light', 'dark'],
  motion: ['system', 'reduced', 'full'],
  moments: ['window', 'notification'],
  language: ['en', 'zh-HK', 'both'],
  look: ['modern', 'plain'],
};

export function createSettings(file, { downloads, language = 'en' }) {
  const defaults = { theme: 'system', motion: 'system', moments: 'window', sound: true, dimSum: true, look: 'modern', language, downloads };
  return {
    get: () => ({ ...defaults, ...readJson(file, {}) }),
    set(patch) {
      const next = this.get();
      for (const [key, value] of Object.entries(patch ?? {})) {
        if (CHOICES[key]?.includes(value)) next[key] = value;
        else if ((key === 'sound' || key === 'dimSum') && typeof value === 'boolean') next[key] = value;
        else if (key === 'downloads' && typeof value === 'string' && isAbsolute(value)) next[key] = value;
        else throw new Error(`Setting ${key} cannot be set to that.`);
      }
      writeJson(file, next);
      return next;
    },
  };
}
