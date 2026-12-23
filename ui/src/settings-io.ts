// Settings as a JSON file. An import is checked value by value: bad values are refused and listed,
// never silently replaced, and School mode cannot be changed by a file.
import { defaults, sanitize, Settings, settings } from './settings';

export const MAX_IMPORT = 256 * 1024;
const PROTECTED: (keyof Settings)[] = ['version', 'schoolMode'];

export type ImportResult =
  | { ok: true; patch: Partial<Settings>; rejected: string[]; unknown: string[] }
  | { ok: false; error: string };

export const exportSettings = (): string => JSON.stringify(settings.get(), null, 2);

export function parseSettingsImport(text: string): ImportResult {
  if (text.length > MAX_IMPORT) return { ok: false, error: 'The file is larger than 256 KiB.' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'The file is not valid JSON.' };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'The file must hold a JSON object.' };
  const source = raw as Record<string, unknown>;
  if (source.version !== 1) return { ok: false, error: 'This is not a version 1 settings file.' };
  const clean = sanitize(source) as unknown as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  const rejected: string[] = [];
  const unknown: string[] = [];
  for (const [key, value] of Object.entries(source)) {
    if (!(key in defaults)) { unknown.push(key); continue; }
    if (PROTECTED.includes(key as keyof Settings)) continue;
    if (same(value, clean[key])) patch[key] = clean[key];
    else rejected.push(key);
  }
  if (!Object.keys(patch).length) return { ok: false, error: 'The file holds no usable settings.' };
  return { ok: true, patch: patch as Partial<Settings>, rejected, unknown };
}

/** Equal ignoring the order of object keys. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => same(x[k], y[k]));
}
