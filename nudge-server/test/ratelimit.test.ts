import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RateLimiter } from '../src/ratelimit.ts';

test('limits per key per window and resets', () => {
  let t = 0;
  const rl = new RateLimiter(2, 1000, 100, () => t);
  assert.ok(rl.hit('a'));
  assert.ok(rl.hit('a'));
  assert.ok(!rl.hit('a'));
  assert.ok(rl.hit('b'));
  t = 1000;
  assert.ok(rl.hit('a'));
});

test('refuses new keys once the key table is full', () => {
  const rl = new RateLimiter(5, 1000, 2, () => 0);
  assert.ok(rl.hit('a'));
  assert.ok(rl.hit('b'));
  assert.ok(!rl.hit('c'));
  assert.ok(rl.hit('a'));
});
