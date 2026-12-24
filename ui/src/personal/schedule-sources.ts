// Outside conditions for schedules: an HTTPS address or a Home Assistant switch. Answers are checked
// strictly, and anything wrong or missing leaves the saved setting in place.
import { settings, setRuleGate, ScheduleRule } from '../settings';
import { vault } from './vault';
import { notifications } from '../notifications';
import { tp } from '../i18n';

export interface Outcome { on: boolean; value?: string; error?: string; at: number }
const results = new Map<string, Outcome & { key: string }>();
let generation = 0;
const keyOf = (r: ScheduleRule) => JSON.stringify([r.source, r.url, r.entity, r.key]);

export function parseAnswer(source: 'api' | 'ha', body: string): { on: boolean; value?: string } {
  const data = JSON.parse(body);
  if (!data || typeof data !== 'object') throw new Error('The answer is not an object.');
  if (source === 'ha') {
    if (data.state !== 'on' && data.state !== 'off') throw new Error('The entity is not an on/off entity.');
    return { on: data.state === 'on' };
  }
  const extra = Object.keys(data).filter((k) => !['version', 'active', 'value'].includes(k));
  if (data.version !== 1 || typeof data.active !== 'boolean' || extra.length || (data.value !== undefined && (typeof data.value !== 'string' || data.value.length > 60))) throw new Error('The answer must be {"version":1,"active":true or false,"value":optional text}.');
  return { on: data.active, ...(data.value !== undefined ? { value: data.value } : {}) };
}

export function targetOf(r: ScheduleRule): { url: string; lan: boolean } | null {
  let base: URL;
  try { base = new URL(r.url ?? ''); } catch { return null; }
  if (base.username || base.password) return null;
  if (r.source === 'ha') {
    if (!/^(input_boolean|switch|binary_sensor)\.[a-z0-9_]{1,64}$/.test(r.entity ?? '')) return null;
    return { url: `${base.origin}/api/states/${r.entity}`, lan: true };
  }
  if (base.protocol !== 'https:' && !/^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(base.hostname)) return null;
  return { url: base.href, lan: false };
}

async function read(url: string, token: string | undefined, lan: boolean): Promise<string> {
  const native = (globalThis as any).window?.materialRadicle?.schedule;
  if (native) {
    const r = await native.fetch({ url, token, lan });
    if (!r.ok) throw new Error(r.error);
    return r.body;
  }
  const res = await fetch(url, { redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(5000), headers: { accept: 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  if (!res.ok) throw new Error(`The address answered ${res.status}.`);
  const body = await res.text();
  if (body.length > 16 * 1024) throw new Error('The answer is larger than 16 KiB.');
  return body;
}

export const outcomeOf = (r: ScheduleRule): Outcome | undefined => { const o = results.get(r.id); return o && o.key === keyOf(r) ? o : undefined; };
export const tokenId = (ruleId: string) => `ha.${ruleId}`;
const originOf = (url: string) => { try { return new URL(url).origin; } catch { return ''; } };
/** A token is stored with the address it was typed for, so that an imported or edited rule cannot
 * send it anywhere else. */
export async function saveToken(rule: ScheduleRule, token: string): Promise<boolean> {
  const origin = originOf(rule.url ?? '');
  return !!origin && vault().put(tokenId(rule.id), JSON.stringify({ origin, token }));
}
export async function tokenFor(rule: ScheduleRule): Promise<string | undefined> {
  try {
    const kept = JSON.parse((await vault().get(tokenId(rule.id))) ?? 'null');
    return kept && kept.origin === originOf(rule.url ?? '') && typeof kept.token === 'string' ? kept.token : undefined;
  } catch { return undefined; }
}

export async function refreshSources(onChange: () => void = () => {}): Promise<void> {
  const mine = ++generation;
  for (const r of settings.get().schedules) {
    if (!r.enabled || (r.source !== 'api' && r.source !== 'ha')) continue;
    const key = keyOf(r), before = outcomeOf(r);
    let next: Outcome;
    try {
      const target = targetOf(r);
      if (!target) throw new Error('The address or entity is not usable.');
      const token = r.source === 'ha' ? await tokenFor(r) : undefined;
      next = { ...parseAnswer(r.source, await read(target.url, token, target.lan)), at: Date.now() };
    } catch (e) {
      next = { on: false, error: e instanceof Error ? e.message : 'It could not be read.', at: Date.now() };
      if (!before?.error) notifications.add({ source: 'fetch', tone: 'error', title: `${tp('Schedule source failed', '排程來源失敗')}: ${r.name || r.key}`, detail: next.error!, href: '#/settings/schedules' });
    }
    // A newer refresh started while this one waited: drop the old answer.
    if (mine !== generation) return;
    results.set(r.id, { ...next, key });
    if (before?.on !== next.on || before?.value !== next.value || before?.error !== next.error) onChange();
  }
}

export function startScheduleSources(onChange: () => void): () => void {
  setRuleGate((r) => outcomeOf(r) ?? { on: false });
  const run = () => void refreshSources(onChange);
  run();
  const timer = setInterval(run, 60_000);
  return () => clearInterval(timer);
}
