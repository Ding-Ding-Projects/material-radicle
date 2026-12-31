import { restartPrompt } from '../node/restart';
// Follow policies (people) and seeding policies (repositories).
import { tp } from '../../i18n';
import { nothing } from 'lit';
import { btn, select, textField } from '../../c';
import { load } from '../../load';
import { canAct, runBridge } from '../../bridge';
import { confirm, toast } from '../../ui';
import { empty } from '../parts';
import { newSearch, searchBox, matcher } from '../search';
import { parseFollowPolicies, parseSeedPolicies, Policy } from '../../parse/network';
import { act, copyValue, hostData, panel, redraw, whyNoHost } from './shared';
import { html, say } from '../../words';

const NID = /^z6Mk[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const RID = /^rad:z[1-9A-HJ-NP-Za-km-z]{20,60}$/;
const SCOPES: [string, string][] = [['followed', 'Followed: delegates and people you follow'], ['all', 'All: everyone who publishes to it']];

const scopes = (): [string, string][] => SCOPES.map(([v, label]) => [v, say(label)]);

const add = { nid: '', alias: '', rid: '', scope: 'followed', block: '' };
const defaults = { policy: 'allow', scope: 'followed' };
function savedDefaults() {
  return load('people:seed-defaults', async () => {
    const result = await runBridge({ op: 'config' });
    if (!result.ok) throw new Error(result.error || tp('Unable to read settings.', '讀唔到設定。'));
    const saved = JSON.parse(result.output)?.node?.seedingPolicy;
    return { policy: saved?.default === 'allow' ? 'allow' : 'block', scope: saved?.scope === 'all' ? 'all' : 'followed' };
  }, defaultControls);
}
const search = newSearch();
const WHY_SHORT = 'rad shortened this id in its list, so it cannot be used from here.';

async function follow() {
  const nid = add.nid.replace(/^did:key:/, '');
  if (!NID.test(nid)) { toast(say('A node id starts with z6Mk. A DID works too.'), { tone: 'error' }); return; }
  if (await act({ op: 'follow', nid, alias: add.alias || undefined }, 'Following', 'follows')) { add.nid = ''; add.alias = ''; redraw(); }
}

async function seed() {
  if (!RID.test(add.rid)) { toast('A repository id starts with rad:z.', { tone: 'error' }); return; }
  if (await act({ op: 'seed-policy', rid: add.rid, scope: add.scope }, say('Seeding policy saved'), 'seeds')) { add.rid = ''; redraw(); }
}

async function block(target: string, key: 'follows' | 'seeds' | '') {
  const what = target.startsWith('rad:') ? 'repository' : 'node';
  if (what === 'repository' ? !RID.test(target) : !NID.test(target)) { toast(say('Give a repository id (rad:z…) or a node id (z6Mk…).'), { tone: 'error' }); return; }
  if (!(await confirm(what === 'node' ? say('Block this node?') : 'Block this repository?', `${target} will no longer be ${what === 'node' ? say('followed: your node stops fetching what it publishes') : say('seeded: your node stops fetching and serving it')}. Its current policy is replaced.`, 'Block'))) return;
  if (await act({ op: 'block', target }, 'Blocked', ...(key ? [key] : ['follows', 'seeds']))) { add.block = ''; redraw(); }
}

async function remove(p: Policy, kind: 'follow' | 'seed') {
  const blocked = p.policy === 'block';
  const title = blocked ? 'Unblock?' : kind === 'follow' ? say('Stop following?') : say('Stop seeding?');
  const lost = blocked ? `The block on ${p.id} is removed. It is then neither blocked nor ${kind === 'follow' ? 'followed' : say('seeded')}.`
    : kind === 'follow' ? say`The follow policy and alias for ${p.id} are removed.` : say`The seeding policy for ${p.id} is removed. Your node stops serving it to others.`;
  if (!(await confirm(title, lost, blocked ? 'Unblock' : 'Remove'))) return;
  await act(kind === 'follow' ? { op: 'unfollow', nid: p.id } : { op: 'unseed', rid: p.id }, blocked ? 'Unblocked' : 'Removed', kind === 'follow' ? 'follows' : 'seeds');
}

function rows(output: string, kind: 'follow' | 'seed') {
  const all = kind === 'follow' ? parseFollowPolicies(output) : parseSeedPolicies(output);
  if (!all.length) {
    return output.trim()
      ? html`<p class="help" role="note">No policies could be read into a list. The original text below has what rad printed.</p>`
      : empty(kind === 'follow' ? 'You follow and block nobody.' : say('No seeding policies yet.'), 'policy');
  }
  const m = matcher(search);
  const list = all.filter((p) => m.test(`${p.id} ${p.label} ${p.policy} ${p.scope}`));
  if (!list.length) return html`<p>Nothing matches the search.</p>`;
  return html`<ul class="rows">${list.map((p) => html`<li>
    <div class="row-text">${p.label ? html`<strong>${p.label}</strong>` : nothing} <span class="badge ${p.policy === 'allow' ? 'state-open' : 'state-closed'}">${p.policy === 'block' ? 'blocked' : kind === 'follow' ? 'followed' : say('seeded')}</span>
      ${kind === 'seed' && p.scope ? html`<span class="muted">scope: ${p.scope}</span>` : nothing}<br>${copyValue(p.id, kind === 'follow' ? say('node id') : 'repository id')}</div>
    <div class="row">
      ${kind === 'seed' && p.policy === 'allow' ? select(`Scope of ${p.label || p.id.slice(0, 12)}`, p.scope || 'followed', scopes(), (v) => { if (!p.partial) void act({ op: 'seed-policy', rid: p.id, scope: v }, 'Scope changed', 'seeds'); }) : nothing}
      ${p.policy === 'allow' ? btn('Block', () => block(p.id, kind === 'follow' ? 'follows' : 'seeds'), { kind: 'text', icon: 'block', disabled: p.partial, why: WHY_SHORT }) : nothing}
      ${btn(p.policy === 'block' ? 'Unblock' : 'Remove', () => remove(p, kind), { kind: 'text', icon: p.policy === 'block' ? 'lock_open' : 'delete', disabled: p.partial, why: WHY_SHORT })}
    </div></li>`)}</ul>`;
}

export function policiesSection() {
  const off = !canAct();
  return html`
    ${canAct() ? searchBox('Search policies', search, redraw) : nothing}
    ${panel(say('People you follow or block'), say('Following a node means your node fetches what it publishes in repositories with the followed scope.'), html`
      <form class="row" @submit=${(e: Event) => { e.preventDefault(); void follow(); }}>
        ${textField(say('Node id or DID'), add.nid, (v) => (add.nid = v.trim()), { placeholder: 'z6Mk…' })}
        ${textField(say('Alias (optional)'), add.alias, (v) => (add.alias = v.trim()))}
        ${btn('Follow', () => follow(), { icon: 'person_add', disabled: off })}</form>
      ${canAct() ? hostData('follows', { op: 'follow-list' }, (o) => rows(o, 'follow')) : nothing}`, 'follows')}
    ${panel(say('Repositories you seed or block'), say('Seeding means your node keeps a copy and serves it to others. The scope says whose changes it fetches.'), html`
      <form class="row" @submit=${(e: Event) => { e.preventDefault(); void seed(); }}>
        ${textField('Repository id', add.rid, (v) => (add.rid = v.trim()), { placeholder: 'rad:z…' })}
        ${select('Scope', add.scope, scopes(), (v) => (add.scope = v))}
        ${btn(say('Seed'), () => seed(), { icon: 'add', disabled: off })}</form>
      ${canAct() ? hostData('seeds', { op: 'seed-list' }, (o) => rows(o, 'seed')) : nothing}`, 'seeds')}
    ${panel('Default for everything else', say('What your node does with repositories you made no choice about, and whose changes it fetches. The node applies a change after a restart.'), html`
      <p class="help">${tp('Allow can use substantial storage and bandwidth. Wait for transfers to finish before restarting.', '自動儲存副本可能會用好多儲存空間同流量。等傳送完成先重新啟動。')}</p>
      ${canAct() ? savedDefaults() : defaultControls(defaults)}`)}
    ${panel('Block by id', say('Block a node or a repository that is not listed above. To undo it, use Unblock in the lists.'), html`
      <form class="row" @submit=${(e: Event) => { e.preventDefault(); void block(add.block, ''); }}>
        ${textField(say('Node id or repository id'), add.block, (v) => (add.block = v.trim()))}
        ${btn('Block', () => block(add.block, ''), { kind: 'outlined', icon: 'block', disabled: off })}</form>`)}
    ${whyNoHost()}`;
}

function defaultControls(defaults: { policy: string; scope: string }) {
  return html`
      <div class="row">${select('Default policy', defaults.policy, [['block', say('Block: seed only what you pick')], ['allow', say('Allow: seed everything it hears about')]], (v) => (defaults.policy = v))}
        ${btn('Save policy', async () => { if (await act({ op: 'seeding-default', policy: defaults.policy }, say('Seeding policy saved. Restart the node to apply it.'), 'config', 'seed-defaults')) restartPrompt(true); }, { kind: 'tonal', disabled: !canAct() })}</div>
      <div class="row">${select('Default scope', defaults.scope, scopes(), (v) => (defaults.scope = v))}
        ${btn('Save scope', async () => { if (await act({ op: 'seeding-scope', scope: defaults.scope }, say('Scope saved. Restart the node to apply it.'), 'config', 'seed-defaults')) restartPrompt(true); }, { kind: 'tonal', disabled: !canAct() })}</div>`;
}
