// The app's own settings, validated on every write.
import { isAbsolute, dirname, join } from 'node:path';
import { appendFileSync, mkdirSync } from 'node:fs';
import { readJson, writeJson } from './jsonfile.mjs';

const CHOICES = {
  theme: ['system', 'light', 'dark'],
  motion: ['system', 'reduced', 'full'],
  moments: ['window', 'notification'],
  language: ['en', 'zh-HK', 'both'],
  look: ['modern', 'plain'],
  reach: ['lan', 'local'],
  imageSource: ['published', 'build'],
};

export function createSettings(file, { downloads, language = 'en' }) {
  const defaults = { theme: 'system', motion: 'system', moments: 'window', sound: true, dimSum: true, look: 'modern', displayName: '', cleanReminder: true, cleanLast: '', cleanUntil: '', quietFrom: 22, quietTo: 8, language, downloads, reach: 'lan', imageSource: 'published', openOwner: true, autoUpdateHosts: true };
  const history = join(dirname(file), 'history.jsonl');
  const record = (entry) => { try { mkdirSync(dirname(history), { recursive: true }); appendFileSync(history, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`); } catch { /* history is best effort */ } };
  return {
    get: () => ({ ...defaults, ...readJson(file, {}) }),
    /** Which keys came from the settings file rather than the built-in defaults. */
    fromFile: () => Object.keys(readJson(file, {})),
    defaults: () => ({ ...defaults }),
    set(patch) {
      const next = this.get();
      for (const [key, value] of Object.entries(patch ?? {})) {
        if (CHOICES[key]?.includes(value)) next[key] = value;
        else if (['sound', 'dimSum', 'cleanReminder', 'openOwner', 'autoUpdateHosts'].includes(key) && typeof value === 'boolean') next[key] = value;
        else if (key === 'displayName' && typeof value === 'string' && value.length <= 60 && !/[\u0000-\u001f]/.test(value)) { if (value.trim() !== next.displayName) record({ kind: value.trim() ? 'rename' : 'reset-name', from: next.displayName, to: value.trim() }); next[key] = value.trim(); }
        else if ((key === 'cleanLast' || key === 'cleanUntil') && typeof value === 'string' && (value === '' || !Number.isNaN(Date.parse(value)))) next[key] = value;
        else if ((key === 'quietFrom' || key === 'quietTo') && Number.isInteger(value) && value >= 0 && value <= 23) next[key] = value;
        else if (key === 'downloads' && typeof value === 'string' && isAbsolute(value)) next[key] = value;
        else throw new Error(`Setting ${key} cannot be set to that.`);
      }
      writeJson(file, next);
      return next;
    },
  };
}
