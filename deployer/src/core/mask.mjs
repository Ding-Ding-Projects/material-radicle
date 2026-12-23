// Replaces secret values before anything is shown, logged or stored.
export function masker(secrets = []) {
  const list = secrets.filter((s) => typeof s === 'string' && s.length >= 3).sort((a, b) => b.length - a.length);
  return (text) => list.reduce((out, secret) => out.split(secret).join('***'), String(text ?? ''));
}

export const quoteForDisplay = (arg) => (/^[\w./:=@,+-]+$/.test(arg) ? arg : JSON.stringify(arg));
export const commandLine = (tool, args) => [tool, ...args].map(quoteForDisplay).join(' ');
