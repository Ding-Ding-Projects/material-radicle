import { describe, expect, it } from 'vitest';
import { scriptOf, setScript, saveExample, mockAnswer, examplesOf } from '../src/views/tools/api/scripts';
import type { PmItem } from '../src/views/tools/api/store';

const answer = { status: 200, statusText: 'OK', ms: 12, size: 7, truncated: false, headers: [['content-type', 'application/json']] as [string, string][], body: '{"a":1}', binary: false, redirects: [] };

describe('request scripts and mocks', () => {
  it('keeps scripts in the Postman event shape', () => {
    const item: PmItem = { name: 'x' };
    setScript(item, 'test', "pm.test('ok', () => {});\nconsole.log(1);");
    setScript(item, 'prerequest', "pm.environment.set('a', '1');");
    expect(scriptOf(item, 'test')).toBe("pm.test('ok', () => {});\nconsole.log(1);");
    expect((item.event as any[]).map((e) => e.listen).sort()).toEqual(['prerequest', 'test']);
    setScript(item, 'test', '');
    expect(scriptOf(item, 'test')).toBe('');
  });
  it('answers from a saved example, for the same method', () => {
    const item: PmItem = { name: 'x' };
    expect(mockAnswer(item, 'GET')).toBeNull();
    saveExample(item, answer, 'GET', 'https://api.example/a');
    expect(examplesOf(item)).toHaveLength(1);
    expect(mockAnswer(item, 'GET')?.body).toBe('{"a":1}');
    expect(mockAnswer(item, 'POST')).toBeNull();
  });
});
