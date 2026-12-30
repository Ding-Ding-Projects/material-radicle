import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'lit';
import { curious, FORMATS, record, save, Snapshot } from '../src/curious';
import { jobSnapshot } from '../src/views/confusion';

const SHA = `sha256:${'a'.repeat(64)}`;
const job = (o: Partial<Snapshot> = {}): Snapshot => ({ job: 'Building the host image', state: 'running', done: 1, total: 3, unit: 'stages', started: 1_700_000_000_000, stages: [{ stage: 'Build', state: 'done' }, { stage: 'Test', state: 'running' }, { stage: 'Push', state: 'waiting' }], ...o });
const settle = () => new Promise((r) => setTimeout(r, 20));
const shown = (read: () => Snapshot, images: boolean) => { const el = document.createElement('div'); document.body.append(el); render(curious(read, images), el); return el; };
afterEach(() => { delete (globalThis as any).showSaveFilePicker; document.body.innerHTML = ''; vi.restoreAllMocks(); });

describe('what the files hold', () => {
  it('says unavailable instead of guessing', () => {
    const r = record({ job: 'Downloading an update', state: 'running', stages: [] });
    expect(r).toMatchObject({ current_stage: null, counted: { done: null, total: null, unit: null }, last_verified_reference: null });
    expect(FORMATS.dockerfile.write(r)).toContain('LABEL progress.total="unavailable"');
  });
  it('names the running stage apart from the last checked result', () => {
    expect(record(job({ reference: SHA }))).toMatchObject({ current_stage: { number: 2, stage: 'Test' }, last_verified_reference: SHA });
    expect(record(job({ reference: 'main' })).last_verified_reference).toBeNull();
  });
  it('leaves out paths, addresses, names and secrets in every format', () => {
    const bad = ['C:\\Users\\sam\\notes.txt', '/home/sam/x', 'https://host.example/x', 'sam@example.org', 'ghp_abcdefghijklmnop123456', 'Copy to nas.local', '<b>x</b>', 'a\nb', 'Token 0123456789abcdef0123'];
    const r = record(job({ job: 'sam@example.org', unit: '/etc', stages: bad.map((stage) => ({ stage, state: 'running' as const })) }));
    for (const f of Object.values(FORMATS)) { const text = f.write(r); for (const b of ['sam', 'ghp_', 'nas', 'host.example', '/etc', '<b>', '0123456789abcdef']) expect(text).not.toContain(b); }
  });
  it('writes image records that can do nothing', () => {
    const r = record(job());
    expect(FORMATS.dockerfile.write(r)).toMatch(/^# Inspection record[^\n]*\nFROM scratch\n(LABEL [^\n]*\n)+$/);
    expect(FORMATS.compose.write(r)).toContain('services: {}');
    expect(FORMATS.csv.write(r).split('\r\n')).toHaveLength(5);
  });
  it('gives a job its own wording only', () => {
    const s = jobSnapshot({ id: 1, kind: 'Clone', title: 'my-secret-project', state: 'running', started: 1, steps: [{ label: 'Reading my-secret-project', at: 1 }, { label: 'Finished', at: 2 }] });
    expect(JSON.stringify(record(s))).not.toContain('secret');
    expect(s.stages).toHaveLength(2);
  });
});

describe('the section', () => {
  it('offers both image files for image work, and only the general ones elsewhere', () => {
    const names = (el: Element) => [...el.querySelectorAll('.curious-list li')].map((li) => li.textContent!.match(/JSON|CSV|Dockerfile|Compose/)![0]);
    expect(names(shown(() => job(), true))).toEqual(['JSON', 'CSV', 'Dockerfile', 'Compose']);
    expect(names(shown(() => job(), false))).toEqual(['JSON', 'CSV']);
  });
  it('reads once at the moment of saving and tells how it ended', async () => {
    const written: string[] = [];
    (globalThis as any).showSaveFilePicker = async () => ({ createWritable: async () => ({ write: async (t: string) => { written.push(t); }, close: async () => {} }) });
    const read = vi.fn(() => job());
    const el = shown(read, true);
    expect(read).not.toHaveBeenCalled();
    (el.querySelector('.curious-list li:nth-child(4) :is(button, md-outlined-button)') as HTMLElement).click(); await settle();
    expect(read).toHaveBeenCalledTimes(1);
    expect(written[0]).toContain('x-progress:');
    expect(el.querySelector('[role="status"]')!.textContent).toContain('Compose: Saved.');
  });
  it('tells a cancelled save from a failed one', async () => {
    const stop = (name: string) => { (globalThis as any).showSaveFilePicker = async () => { throw Object.assign(new Error('x'), { name }); }; };
    stop('AbortError'); expect(await save('a', 'b', 'text/plain')).toBe('cancelled');
    (globalThis as any).showSaveFilePicker = async () => ({ createWritable: async () => ({ write: async () => { throw new Error('disk full'); }, close: async () => {} }) });
    expect(await save('a', 'b', 'text/plain')).toBe('failed');
    URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {};
    stop('SecurityError'); expect(await save('a', 'b', 'text/plain')).toBe('handed');
  });
});
