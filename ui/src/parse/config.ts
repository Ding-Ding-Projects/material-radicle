// The configuration `rad config` prints, flattened into the key paths `rad config set` takes.

export interface ConfigEntry { key: string; value: unknown }

export function flattenConfig(output: string): ConfigEntry[] | null {
  let root: unknown;
  try { root = JSON.parse(output); } catch { return null; }
  if (!root || typeof root !== 'object' || Array.isArray(root)) return null;
  const out: ConfigEntry[] = [];
  const walk = (value: unknown, path: string) => {
    if (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length) {
      for (const [k, v] of Object.entries(value)) walk(v, path ? `${path}.${k}` : k);
    } else out.push({ key: path, value });
  };
  walk(root, '');
  return out;
}

export const CONFIG_KEY = /^[A-Za-z][A-Za-z0-9]*(\.[A-Za-z][A-Za-z0-9]*)*$/;

/**
 * Turns what was typed into the JSON value to send. A field that holds text takes plain text;
 * everything else must be written as JSON. Returns an error message when it cannot be used.
 */
export function configValue(typed: string, current: unknown): { json: string } | { error: string } {
  if (typeof current === 'string') return { json: JSON.stringify(typed) };
  const t = typed.trim();
  try { JSON.parse(t); } catch { return { error: 'Write a JSON value: a number, true, false, null, "text", [list] or {object}.' }; }
  if (t.startsWith('-')) return { error: 'Negative numbers cannot be set from here.' };
  return { json: t };
}
