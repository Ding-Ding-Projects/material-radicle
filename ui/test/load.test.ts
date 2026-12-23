import { describe, expect, it } from 'vitest';
import { html } from 'lit';
import { load, setRerender } from '../src/load';

describe('load', () => {
  it('never starts a fetch inside the render that asked for it', async () => {
    let rendering = false;
    let nested = false;
    setRerender(() => {});
    rendering = true;
    load('test:nested', async () => { nested = rendering; return 1; }, () => html``);
    rendering = false;
    await new Promise((r) => setTimeout(r));
    expect(nested).toBe(false);
  });
});
