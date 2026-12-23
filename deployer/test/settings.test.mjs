import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSettings } from '../src/core/settings.mjs';

test('new settings: look, bilingual, display name with history, reminder and quiet hours', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mrd-set-'));
  const s = createSettings(join(dir, 's.json'), { downloads: dir });
  assert.equal(s.get().look, 'modern');
  assert.deepEqual(s.fromFile(), []);
  s.set({ look: 'plain', language: 'both', displayName: 'My deployer', quietFrom: 23, cleanReminder: false });
  assert.equal(s.get().look, 'plain');
  assert.ok(s.fromFile().includes('displayName'));
  s.set({ displayName: '' });
  const lines = readFileSync(join(dir, 'history.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(lines.map((l) => l.kind), ['rename', 'reset-name']);
  assert.throws(() => s.set({ look: 'weird' }));
  assert.throws(() => s.set({ displayName: 'x'.repeat(61) }));
  assert.throws(() => s.set({ quietTo: 24 }));
  assert.throws(() => s.set({ cleanLast: 'not a date' }));
});
