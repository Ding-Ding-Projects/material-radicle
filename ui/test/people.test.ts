import { describe, it, expect } from 'vitest';
import { parseSelf } from '../src/parse/self';
import { parseInbox } from '../src/parse/inbox';
import { parseRunning, parseSessions, parseRouting, parseFollowPolicies, parseSeedPolicies } from '../src/parse/network';
import { parseLogs, filterLogs, parseEvents } from '../src/parse/activity';
import { parseHistory, parseIdentityDoc, parseProposals } from '../src/parse/identity';
import { flattenConfig, configValue } from '../src/parse/config';
import { updateOp } from '../src/views/node/identity-doc';
import { answerDemo } from '../src/demo-bridge';

const NID = 'z6Mkr5MtqdCJrNQ6VXfnapKp4aeenSwfoJgPRctWDr4Rq4ro';
const RID = 'rad:z4RYYoPHQGiRRgeknpmr143EhyJTK';

describe('rad self', () => {
  // Printed by rad 1.10.3 on a test node.
  const out = `Alias        alice
DID          did:key:${NID}
Node         running (/radicle/node/control.sock)
SSH          not running
├╴Key (hash) SHA256:G0ec40rlT0BKzDqgPcekRPTVHXsWKI8AdMft3Xg9JeY
└╴Key (full) ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIEgL
Home         /radicle
├╴Config     /radicle/config.json
└╴Node       /radicle/node`;
  it('reads each value and keeps the node state apart from the node folder', () => {
    expect(parseSelf(out)).toMatchObject({ alias: 'alice', nid: NID, node: 'running (/radicle/node/control.sock)', nodeDir: '/radicle/node', keyFull: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIEgL' });
  });
  it('gives nothing when there is no identity in the text', () => expect(parseSelf('Error: no profile')).toBeNull());
});

describe('inbox', () => {
  it('groups by repository and marks unread rows', () => {
    const box = parseInbox('╭────╮\n│ garden │\n├────┤\n│ 001 ● issue Title open alice │\n│ 002   patch Other │\n╰────╯');
    expect(box.groups).toEqual([{ repository: 'garden', items: [{ id: '001', unread: true, text: 'issue Title open alice' }, { id: '002', unread: false, text: 'patch Other' }] }]);
    expect(box.unread).toBe(1);
    expect(box.unreadable).toBe(false);
  });
  it('knows an empty inbox and admits text it cannot read', () => {
    expect(parseInbox('Your inbox is empty.')).toMatchObject({ empty: true, unreadable: false });
    expect(parseInbox('something new')).toMatchObject({ empty: false, unreadable: true });
  });
});

describe('node network', () => {
  it('tells running from stopped', () => {
    expect(parseRunning(`✓ Node is running with Node ID ${NID}`)).toBe('running');
    expect(parseRunning('✗ Node is not running')).toBe('stopped');
    expect(parseRunning('')).toBe('unknown');
  });
  it('reads the session table with the legend symbols', () => {
    const out = `╭───╮\n│ Node ID   Address   ?   ⤭   Since │\n├───┤\n│ ${NID}   peer:8776   ✓   ↗   1.100 second(s) │\n╰───╯`;
    expect(parseSessions(out)).toEqual([{ nid: NID, address: 'peer:8776', state: 'connected', direction: 'outbound', since: '1.100 second(s)' }]);
  });
  it('reads routes and both kinds of policy', () => {
    expect(parseRouting(`│ ${RID} ${NID} │`)).toEqual([{ rid: RID, nid: NID }]);
    expect(parseFollowPolicies(`│ did:key:${NID}   bob   block │`)).toEqual([{ id: NID, policy: 'block', scope: '', label: 'bob', partial: false }]);
    expect(parseSeedPolicies(`│ ${RID}   demo   allow   followed │`)).toEqual([{ id: RID, policy: 'allow', scope: 'followed', label: 'demo', partial: false }]);
    expect(parseFollowPolicies('│ z6Mkr5M…r4Rq4ro bob allow │')[0].partial).toBe(true);
  });
});

describe('logs and events', () => {
  const logs = parseLogs('2026-01-05T10:00:00.000Z INFO  node     Starting\n2026-01-05T10:00:01.000Z ERROR service  Broke\n  at line 2\n2026-01-05T10:00:02.000Z DEBUG x y');
  it('keeps continuation lines with their entry', () => expect(logs[1].message).toBe('Broke\n  at line 2'));
  it('filters by severity and text', () => {
    expect(filterLogs(logs, 'INFO', () => true).map((l) => l.level)).toEqual(['INFO', 'ERROR']);
    expect(filterLogs(logs, 'all', (v) => v.includes('line 2'))).toHaveLength(1);
  });
  it('breaks JSON events into fields and keeps other lines whole', () => {
    expect(parseEvents('{"type":"peerConnected","nid":"abc"}\nplain line\n✗ Error: timed out reading from control socket').map((e) => e.kind || e.text)).toEqual(['peerConnected', 'plain line']);
  });
});

describe('identity document', () => {
  const doc = `{"payload":{"xyz.radicle.project":{"name":"n","description":"d","defaultBranch":"main"}},"delegates":["did:key:${NID}"],"threshold":1}`;
  it('reads the document, treating a missing visibility as public', () => expect(parseIdentityDoc(doc)).toMatchObject({ name: 'n', visibility: 'public', threshold: 1 }));
  it('reads the history', () => {
    const h = parseHistory(`commit d02fb9aa1b1e0015731a1a590053b5bbc91a5735\nblob f5b6\ndate Wed, 23 Dec 2026 09:40:19 +0000\n\n    Initialize identity\n\n${doc}\n`);
    expect(h[0]).toMatchObject({ title: 'Initialize identity', date: 'Wed, 23 Dec 2026 09:40:19 +0000' });
    expect(h[0].doc?.name).toBe('n');
  });
  it('reads the revision list', () => {
    expect(parseProposals('│ ●   ID   Title   Author   Status │\n│ ●   d02fb9a   Initial revision   alice (you)   accepted   5 seconds ago   none │')[0])
      .toMatchObject({ id: 'd02fb9a', status: 'accepted', summary: 'Initial revision · alice (you)' });
  });
  it('refuses a proposal with nothing to change or a bad DID', () => {
    const d = { title: 't', description: 'w', delegate: '', rescind: '', threshold: '', visibility: '', allow: '', disallow: '', name: '', projectDescription: '', defaultBranch: '' };
    expect(updateOp(RID, d)).toHaveProperty('error');
    expect(updateOp(RID, { ...d, delegate: 'alice' })).toHaveProperty('error');
    expect(updateOp(RID, { ...d, threshold: '0' })).toHaveProperty('error');
    expect(updateOp(RID, { ...d, delegate: `did:key:${NID}`, threshold: '2' })).toHaveProperty('op.threshold', 2);
  });
});

describe('configuration', () => {
  it('flattens to key paths', () => expect(flattenConfig('{"node":{"alias":"a","listen":[]}}')).toEqual([{ key: 'node.alias', value: 'a' }, { key: 'node.listen', value: [] }]));
  it('quotes text and requires JSON elsewhere', () => {
    expect(configValue('bob', 'alice')).toEqual({ json: '"bob"' });
    expect(configValue('10', 5)).toEqual({ json: '10' });
    expect(configValue('ten', 5)).toHaveProperty('error');
  });
});

describe('demo samples', () => {
  it('parse the same way real output does', async () => {
    await import('../src/views/node/demo');
    const out = (op: any) => answerDemo(op).output;
    expect(parseSelf(out({ op: 'self' }))?.alias).toBe('demo-you');
    expect(parseInbox(out({ op: 'inbox' }))).toMatchObject({ total: 3, unread: 2, unreadable: false });
    expect(parseSessions(out({ op: 'node-sessions' }))).toHaveLength(2);
    expect(parseFollowPolicies(out({ op: 'follow-list' }))).toHaveLength(2);
    expect(parseSeedPolicies(out({ op: 'seed-list' }))).toHaveLength(2);
    expect(parseProposals(out({ op: 'id-list' }))).toHaveLength(2);
    expect(parseHistory(out({ op: 'inspect', what: 'history' }))[0].doc?.delegates).toHaveLength(2);
  });
});
