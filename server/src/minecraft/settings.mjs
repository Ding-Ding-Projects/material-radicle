// server.properties: a description of the common settings, and a writer that leaves every line it
// does not change exactly as it found it.
import { refuse } from './say.mjs';
import { SKIP } from './backup.mjs';

/** A world kept anywhere else, or under a name the backup leaves out, would be missing from every backup. */
const TAKEN = new Set(['plugins', 'mods', 'config', 'libraries', 'versions', 'logs', 'cache', 'backups']);
export const worldInside = (name) => typeof name === 'string' && /^[A-Za-z0-9 _.-]{1,64}$/.test(name) && !/^\./.test(name) && !/[. ]$/.test(name)
  && !SKIP.has(name.toLowerCase()) && !TAKEN.has(name.toLowerCase()) && !/\.(json|properties|txt|jar|yml|yaml|toml)$/i.test(name);
/** Ports the app itself uses on the host, which a game server must not take. */
const OWN_PORTS = new Set([8080, 8081, 8776]);

// The server writes its file the Java way, with a backslash before some characters.
const plain = (v) => v.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_m, c) => (c.length > 1 ? String.fromCharCode(parseInt(c.slice(1), 16)) : ({ n: '\n', t: '\t', r: '\r', f: '\f' })[c] ?? c));

const flag = { type: 'boolean' };
const whole = (min, max) => ({ type: 'number', min, max });
const one = (...choices) => ({ type: 'choice', choices });
const words = { type: 'text' };

/** Settings with their own control. Any other line in the file is shown as text and kept. */
export const KNOWN = {
  motd: words, 'level-name': words, 'level-seed': words,
  gamemode: one('survival', 'creative', 'adventure', 'spectator'),
  difficulty: one('peaceful', 'easy', 'normal', 'hard'),
  hardcore: flag, pvp: flag, 'force-gamemode': flag, 'allow-flight': flag, 'allow-nether': flag,
  'max-players': whole(1, 1000), 'view-distance': whole(3, 32), 'simulation-distance': whole(3, 32),
  'spawn-protection': whole(0, 10000), 'player-idle-timeout': whole(0, 10000),
  'white-list': flag, 'enforce-whitelist': flag, 'online-mode': flag, 'enable-command-block': flag,
  'server-port': whole(1024, 65535), 'server-ip': words, 'enable-status': flag, 'hide-online-players': flag,
  'query.port': whole(1024, 65535), 'rcon.port': whole(1024, 65535), 'enable-rcon': flag, 'enable-query': flag,
};

export function parse(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const at = line.indexOf('=');
    if (at > 0 && !line.startsWith('#')) out[line.slice(0, at).trim()] = plain(line.slice(at + 1));
  }
  return out;
}

function checked(key, value) {
  const bad = () => refuse(`That value does not suit ${key}.`, `${key} 唔收呢個值。`);
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(key)) refuse('That is not a setting name.', '呢個唔係設定名。');
  const v = String(value);
  if (v.length > 500 || /[\r\n\0]/.test(v)) bad();
  const k = Object.hasOwn(KNOWN, key) ? KNOWN[key] : undefined;
  if (key === 'level-name' && !worldInside(v)) refuse('The world folder is one plain name inside the server folder, and not one that backups leave out (logs, cache, libraries, versions).', '世界資料夾要係伺服器資料夾入面一個普通名，亦唔可以係備份會略過嘅名（logs、cache、libraries、versions）。');
  if (k?.type === 'boolean' && v !== 'true' && v !== 'false') bad();
  if (k?.type === 'choice' && !k.choices.includes(v)) bad();
  if (k?.type === 'number' && !(/^\d+$/.test(v) && Number(v) >= k.min && Number(v) <= k.max)) bad();
  if (/(^|[.-])port$/.test(key) && OWN_PORTS.has(Number(v))) refuse(`Port ${v} is used by Material Radicle itself. Choose another one.`, `${v} 號埠 Material Radicle 自己用緊，揀過第二個。`);
  if (key === 'rcon.password' && v.length < 12) refuse('Remote control needs a password of at least 12 characters, because anyone who reaches the port can use it.', '遙距控制要至少 12 個字嘅密碼，因為任何連到個埠嘅人都用得。');
  return v.replace(/\\/g, '\\\\');
}

/** The file text with these values changed. Values that did not change are not rewritten. */
export function change(text, values) {
  const now = parse(text);
  const want = new Map(Object.entries(values).filter(([k, v]) => String(v) !== now[k]).map(([k, v]) => [k, checked(k, v)]));
  const lines = text ? text.split(/\r?\n/) : [];
  if (lines.at(-1) === '') lines.pop();
  const out = lines.map((line) => {
    const key = line.startsWith('#') ? '' : line.slice(0, Math.max(line.indexOf('='), 0)).trim();
    if (!want.has(key)) return line;
    const value = want.get(key);
    want.delete(key);
    return `${key}=${value}`;
  });
  return [...out, ...[...want].map(([k, v]) => `${k}=${v}`), ''].join('\n');
}
