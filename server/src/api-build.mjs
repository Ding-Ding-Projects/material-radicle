// Turns a saved request into what goes on the wire. Plain functions, shared by the host and the app.
const NAME = /\{\{\s*([\w.-]+)\s*\}\}/g;

/** Fills {{name}} placeholders. Names with no value stay as written and are listed. */
export function substitute(text, vars, missing = new Set()) {
  return String(text ?? '').replace(NAME, (whole, name) => {
    if (Object.hasOwn(vars, name)) return String(vars[name]);
    missing.add(name);
    return whole;
  });
}

const base64 = (text) => {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
};

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const on = (rows) => (Array.isArray(rows) ? rows : []).filter((r) => r && r.on !== false && r.key);

/**
 * spec: { method, url, params, headers, body: { mode, text, form }, auth }
 * Returns { method, url, headers, body, missing }.
 */
export function buildRequest(spec, vars = {}) {
  const missing = new Set();
  const fill = (t) => substitute(t, vars, missing);
  const method = METHODS.includes(spec?.method) ? spec.method : 'GET';
  let url = fill(spec?.url).trim();
  const headers = {};
  const setHeader = (key, value) => {
    const old = Object.keys(headers).find((k) => k.toLowerCase() === key.toLowerCase());
    if (old) delete headers[old];
    headers[key] = value;
  };
  const query = on(spec?.params).map((r) => [fill(r.key), fill(r.value)]);
  const auth = spec?.auth ?? { type: 'none' };
  if (auth.type === 'apikey' && auth.in === 'query' && auth.key) query.push([fill(auth.key), fill(auth.value)]);
  if (query.length) {
    const [head, hash] = url.split('#');
    url = head + (head.includes('?') ? '&' : '?') + query.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&') + (hash ? `#${hash}` : '');
  }
  const body = spec?.body ?? { mode: 'none' };
  let data;
  if (method !== 'GET' && method !== 'HEAD') {
    if (body.mode === 'json' || body.mode === 'text') {
      data = fill(body.text);
      setHeader('Content-Type', body.mode === 'json' ? 'application/json' : 'text/plain; charset=utf-8');
    } else if (body.mode === 'form') {
      data = on(body.form).map((r) => `${encodeURIComponent(fill(r.key))}=${encodeURIComponent(fill(r.value))}`).join('&');
      setHeader('Content-Type', 'application/x-www-form-urlencoded');
    }
  }
  for (const r of on(spec?.headers)) setHeader(fill(r.key), fill(r.value));
  if (auth.type === 'bearer') setHeader('Authorization', `Bearer ${fill(auth.token)}`);
  if (auth.type === 'basic') setHeader('Authorization', `Basic ${base64(`${fill(auth.username)}:${fill(auth.password)}`)}`);
  if (auth.type === 'apikey' && auth.in !== 'query' && auth.key) setHeader(fill(auth.key), fill(auth.value));
  return { method, url, headers, body: data, missing: [...missing] };
}

/** Replaces every secret value, plain or encoded, so an echoing server cannot put it on screen. */
export function mask(text, secrets) {
  let out = String(text ?? '');
  for (const [name, value] of Object.entries(secrets)) {
    if (!value || value.length < 3) continue;
    for (const form of new Set([value, encodeURIComponent(value), base64(value)])) out = out.split(form).join(`{{${name}}}`);
  }
  return out;
}
