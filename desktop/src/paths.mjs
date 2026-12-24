// What a dropped path really is. The page only learns a name, a kind and, for something inside the
// workspace, where it sits there.
import { statSync } from 'node:fs';
import { isAbsolute, relative, sep, basename } from 'node:path';

export function pathInfo(path, { workspace, isInside }) {
  if (typeof path !== 'string' || !isAbsolute(path) || path.length > 4096 || path.includes('\0')) return { exists: false };
  let stat;
  try { stat = statSync(path); } catch { return { exists: false }; }
  const inside = isInside(workspace, path, true);
  return {
    exists: true, path, name: basename(path), directory: stat.isDirectory(),
    workspacePath: inside ? relative(workspace, path).split(sep).join('/') : null,
  };
}
