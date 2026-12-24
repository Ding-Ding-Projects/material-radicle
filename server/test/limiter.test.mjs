import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLimiter } from '../src/auth-sessions.mjs';

test('ending a wait early borrows the next window instead of adding attempts', () => {
  let time = 0;
  const limiter = createLimiter({ limit: 2, windowMs: 100, now: () => time });
  let allowed = 0;
  // Attempt and borrow as fast as possible for ten windows.
  for (time = 0; time < 1000; time += 1) {
    if (limiter.take('a') === 0) allowed += 1;
    limiter.borrow('a');
  }
  assert.ok(allowed <= 22, `${allowed} attempts were allowed`);
});
