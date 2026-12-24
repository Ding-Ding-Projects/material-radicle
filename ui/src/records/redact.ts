// Takes passwords and access tokens out of text before it is written to the history or a file.
const TOKEN = /\b(?:gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{20,})\b/g;

export function redactText(text: string): string {
  return text
    // Any name in a web address can be a token; other schemes only hide a name that comes with a password.
    .replace(/(https?:\/\/)[^/\s?#"']*@/gi, '$1***@')
    .replace(/([a-z][a-z0-9+.-]*:\/\/)[^/\s?#"'@:]*:[^/\s?#"']*@/gi, '$1***@')
    .replace(/([?&](?:access_token|token|api_?key|key|secret|password|passwd|auth|signature|sig)=)[^&#\s"']+/gi, '$1***')
    .replace(TOKEN, '***');
}

/** The same value with every text inside it cleaned. */
export function redact<T>(value: T): T {
  if (typeof value === 'string') return redactText(value) as T;
  if (Array.isArray(value)) return value.map((v) => redact(v)) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redact(v)])) as T;
  return value;
}
