// These fail if the server pages, or what they ask the host for, are taken away.
import { describe, it, expect, beforeAll } from 'vitest';
import { startShell } from '../src/shell';

const server = { id: 'abc123abc123', name: 'Garden', version: '1.21.4', port: 25565, memoryMb: 2048, java: 21, eula: false, state: 'stopped', downloaded: true, players: [], log: [], forceAfter: 60000, crashed: false };
const asked: string[] = [];
const answers: Record<string, unknown> = { 'mc-list': [server], 'mc-status': { java: 21, folder: 'servers' }, 'mc-view': server, 'mc-settings': { values: { motd: 'Hello' }, known: { motd: { type: 'text' } } }, 'mc-players': { online: [], allowed: ['Robin'], ops: [], banned: [] }, 'mc-backups': [], 'mc-versions': [{ id: '1.21.4', type: 'release', released: '' }] };

describe('the Minecraft server pages', () => {
  let root: HTMLElement;
  beforeAll(() => {
    (globalThis as any).materialRadicle = { bridge: { capabilities: async () => ({ git: true, rad: false, docker: false }), run: async (op: { op: string }) => { asked.push(op.op); return { ok: true, output: JSON.stringify(answers[op.op] ?? null) }; } } };
    root = document.createElement('div'); document.body.append(root); location.hash = '#/tools'; startShell(root);
  });
  const show = async (hash: string, expected: RegExp) => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    for (let i = 0; i < 100 && !expected.test(root.textContent ?? ''); i++) await new Promise((r) => setTimeout(r, 50));
    expect(root.textContent).toMatch(expected);
  };
  it('lists servers and draws each page from the host answers', async () => {
    await show('#/tools/servers', /Garden[\s\S]*Java 21 is installed/);
    await show('#/tools/servers/new', /Make the server/);
    await show(`#/tools/servers/${server.id}`, /Minecraft licence/);
    await show(`#/tools/servers/${server.id}/console`, /One command|Nothing yet/);
    await show(`#/tools/servers/${server.id}/settings`, /Find a setting|Stopped/);
    await show(`#/tools/servers/${server.id}/players`, /Robin/);
    await show(`#/tools/servers/${server.id}/backups`, /No backup yet/);
    for (const op of ['mc-list', 'mc-view', 'mc-settings', 'mc-players', 'mc-backups', 'mc-versions']) expect(asked).toContain(op);
  });
});
