import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'lit';
import { CopyNode, CopyRepo, Picture, remoteHost, statusOf, switchOff, take, copies, STALE } from '../src/copies';
import { answerOf, eatBar, matching, QUESTIONS, safePanel, statusText } from '../src/views/copies/view';
import { defaults, settings } from '../src/settings';
import { bridgeCapabilities } from '../src/bridge';
import { html } from 'lit';

const node = (state: CopyNode['state'], extra: Partial<CopyNode> = {}): CopyNode => ({
  nid: `z6Mk${state}`, name: `${state}-node`, state, online: true, lastSeen: 1, version: state === 'done' ? '4c0e1d7' : null, sent: null, confirmedAt: state === 'done' ? 1 : null, retry: null, ...extra,
});
const repo = (nodes: CopyNode[], extra: Partial<CopyRepo> = {}): CopyRepo => ({ rid: 'rad:z3abc', name: 'demo-garden', known: true, private: false, mine: true, leftOut: false, version: '4c0e1d7', since: 1, nodes, ...extra });
const picture = (repos: CopyRepo[], extra: Partial<Picture> = {}): Picture => ({ node: 'running', checkedAt: Date.now(), auto: true, repos, jobs: [], ...extra });
const draw = (view: unknown) => { const el = document.createElement('div'); render(html`${view}`, el); return el; };

beforeEach(() => settings.set({ ...defaults }));

describe('who holds a copy', () => {
  it('names each state, and counts a copy only when it is confirmed', () => {
    expect(statusOf(repo([]))).toBe('only');
    expect(statusOf(repo([node('eating')]))).toBe('copying');
    expect(statusOf(repo([node('done'), node('waiting')]))).toBe('copying');
    expect(statusOf(repo([node('done'), node('stalled')]))).toBe('on');
    expect(statusOf(repo([node('old', { version: '8f31c2a' })]))).toBe('older');
    expect(statusOf(repo([], { known: false }))).toBe('unknown');
    expect(statusText(repo([node('done')], { private: true }))).toMatch(/^Private: only the people you allow\. On 1 other node$/);
  });

  it('draws one segment per node with a text value', () => {
    const bar = draw(eatBar(repo([node('done'), node('eating'), node('refused')]))).querySelector('[role="progressbar"]')!;
    expect(bar.querySelectorAll('.es')).toHaveLength(2);
    expect([bar.getAttribute('aria-valuenow'), bar.getAttribute('aria-valuemax')]).toEqual(['1', '2']);
    expect(bar.getAttribute('aria-valuetext')).toBe('1 of 2 nodes have saved a full copy of the newest version. eating-node: Eating now');
  });
});

describe('the switch-off answer', () => {
  const kinds = (p: Picture) => switchOff(p).blockers.map((b) => b.kind);
  it('is yes only when every owned repository is on an online node and nothing runs', () => {
    expect(switchOff(picture([repo([node('done')])])).answer).toBe('yes');
    expect(kinds(picture([repo([node('done'), node('eating')])]))).toEqual(['copying']);
    expect(switchOff(picture([repo([node('done'), node('stalled')])])).answer).toBe('yes');
    expect(kinds(picture([repo([node('done', { online: false })])]))).toEqual(['offline']);
    expect(kinds(picture([repo([])]))).toEqual(['only']);
    expect(kinds(picture([repo([node('done')])], { jobs: [{ id: 1, op: 'clone', rid: null, since: 1 }] }))).toEqual(['job']);
    expect(switchOff(picture([repo([], { mine: false })])).answer).toBe('yes');
    expect(switchOff(picture([repo([node('done')])], { node: 'unreachable' })).answer).toBe('unknown');
  });

  it('leaves a private repository out only after the person says so', () => {
    expect(kinds(picture([repo([], { private: true })]))).toEqual(['only']);
    expect(switchOff(picture([repo([], { private: true, leftOut: true })])).answer).toBe('yes');
  });

  it('knows the host is another computer', () => {
    expect(remoteHost('http://localhost:8080')).toBe(false);
    expect(remoteHost('https://radicle.example.net')).toBe(true);
  });

  it('keeps the last facts as old when the node cannot be read', async () => {
    take(picture([repo([node('done')])]));
    take({ node: 'unreachable', checkedAt: 0, auto: true, repos: [], jobs: [] });
    expect([copies()!.node, copies()!.repos.length]).toEqual(['unreachable', 1]);
    settings.set({ demo: true });
    await bridgeCapabilities();
    const el = draw(safePanel());
    expect(el.textContent).toContain('This is the last answer');
    expect(el.textContent).toContain('Not known');
  });
});

describe('questions', () => {
  it('answers from the live picture and changes with it', () => {
    const off = QUESTIONS[0];
    expect(off.answer(picture([repo([node('done')])]))).toContain('Everything is eaten, you can switch this computer off');
    expect(off.answer(picture([repo([node('done'), node('stalled')])]))).toContain('Yes, you can switch this computer off');
    expect(off.answer(picture([repo([node('eating')])]))).toContain('demo-garden is still being eaten, 0 of 1 nodes done');
    expect(QUESTIONS[1].answer(picture([repo([node('done')])]))).toBe('done-node has the newest version of demo-garden (Online now).');
    expect(matching()).toHaveLength(QUESTIONS.length);
  });
});

describe('never a wrong yes', () => {
  it('counts a repository that cannot be read, and commits that are not pushed', () => {
    expect(switchOff(picture([repo([], { known: false, mine: false })])).answer).toBe('no');
    const p = picture([repo([node('done')], { unpushed: ['garden'] })]);
    expect(switchOff(p).blockers.map((b) => b.kind)).toEqual(['unpushed']);
    expect(QUESTIONS[0].answer(p)).toContain('demo-garden has commits that are not pushed yet, in garden');
  });

  it('shows an answer as old once the host stops answering', () => {
    vi.useFakeTimers();
    take(picture([repo([node('done')])]));
    expect(copies()!.node).toBe('running');
    vi.advanceTimersByTime(STALE + 1);
    expect(copies()!.node).toBe('unreachable');
    expect(switchOff(copies()!).answer).toBe('unknown');
    expect(answerOf(QUESTIONS[3], copies()!)).toMatch(/^Last known, from .*not current: Yes for demo-garden/);
    vi.useRealTimers();
  });

  it('reads the host’s times on this computer’s clock', () => {
    const now = Date.now();
    take(picture([repo([node('done')], { since: now - 3_600_000 - 5000 })], { checkedAt: now - 3_600_000 }));
    expect(Math.abs(copies()!.repos[0].since! - (now - 5000))).toBeLessThan(1000);
  });
});
