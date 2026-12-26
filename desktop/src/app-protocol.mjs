// The app:// scheme: serves the built web app and the sign-in window from their own folders only,
// each with a strict content security policy.
import { resolve, sep } from 'node:path';

export const POLICIES = {
  // The web app. Styles are set from script by the components; connect-src allows the node
  // address the person types in Settings.
  ui: "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' http: https: ws: wss:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  // The sign-in window talks only to the desktop main process.
  prompt: "default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

/** The file inside `root` that a URL path names, or null if it points anywhere else. */
export function resolveInside(root, pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { return null; }
  if (decoded.includes('\0')) return null;
  const base = resolve(root);
  const file = resolve(base, `.${decoded.startsWith('/') ? '' : '/'}${decoded}`);
  return file.startsWith(base + sep) ? file : null;
}
