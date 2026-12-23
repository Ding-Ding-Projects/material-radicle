// `rad self` prints "Name   value" lines, with tree marks in front of the nested ones.
import { lines } from './table';

export interface SelfInfo {
  alias: string; did: string; nid: string; node: string; ssh: string;
  keyHash: string; keyFull: string; home: string; config: string; storage: string; keys: string; nodeDir: string;
}

const FIELDS: Record<string, keyof SelfInfo> = {
  'alias': 'alias', 'did': 'did', 'node': 'node', 'ssh': 'ssh', 'key (hash)': 'keyHash', 'key (full)': 'keyFull',
  'home': 'home', 'config': 'config', 'storage': 'storage', 'keys': 'keys',
};

export function parseSelf(output: string): SelfInfo | null {
  const out: SelfInfo = { alias: '', did: '', nid: '', node: '', ssh: '', keyHash: '', keyFull: '', home: '', config: '', storage: '', keys: '', nodeDir: '' };
  let afterHome = false;
  for (const raw of lines(output)) {
    const m = /^[\s├└╴│─]*(Alias|DID|Node|SSH|Key \(hash\)|Key \(full\)|Home|Config|Storage|Keys)\s+(\S.*?)\s*$/i.exec(raw);
    if (!m) continue;
    let key = FIELDS[m[1].toLowerCase()];
    // "Node" appears twice: the node state at the top and, under Home, its folder.
    if (key === 'node' && afterHome) key = 'nodeDir';
    if (key === 'home') afterHome = true;
    out[key] = m[2];
  }
  if (!out.did) return null;
  out.nid = out.did.replace(/^did:key:/, '');
  return out;
}
