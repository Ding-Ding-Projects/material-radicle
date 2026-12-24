// Machine tools page: listed under Tools, honest in a browser, and driven by the desktop requests.
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'lit';
import { TOOLS } from '../src/views/tools/registry';
import { view } from '../src/views/tools/machines';

const draw = (params: string[] = []) => { const box = document.createElement('div'); render(view(params), box); return box; };
const tick = () => new Promise((r) => setTimeout(r, 0));
afterEach(() => { delete (globalThis as any).materialRadicle; });

describe('machine tools', () => {
  it('is on the Tools page', () => { expect(TOOLS.map((t) => t.id)).toContain('machines'); });

  it('says it needs the desktop app in a browser', () => {
    const page = draw(['vms']);
    expect(page.textContent).toContain('desktop app');
    expect(page.querySelector('.sub-tabs')).toBeNull();
  });

  it('asks this computer for its machines and shows them', async () => {
    const asked: string[] = [];
    (globalThis as any).materialRadicle = { machines: { run: async (r: { op: string }) => { asked.push(r.op); return { ok: true, value: [{ path: 'C:\\m\\a.vmx', name: 'demo-one', system: 'debian12-64', cores: 2, memoryMb: 4096, running: false }] }; } } };
    draw(['vms']);
    await tick(); await tick();
    const page = draw(['vms']);
    expect(asked).toEqual(['vm-list']);
    expect(page.textContent).toContain('demo-one');
    expect(page.textContent).toContain('4 GB');
  });
});
